const HOST = 'com.aero.yt_presence'
const CREDIT = 'yt-presence, by aero!'

let port = null
let current = null

function showError(message) {
  console.error(message)
  chrome.action.setBadgeText({ text: '!' })
  chrome.action.setTitle({ title: `yt-presence: ${message}` })
}

function connect() {
  port = chrome.runtime.connectNative(HOST)
  port.onMessage.addListener(msg => {
    if (msg.error) {
      showError(msg.error.message || msg.error.data?.message || 'discord error')
    } else {
      chrome.action.setBadgeText({ text: '' })
      chrome.action.setTitle({ title: 'yt-presence' })
    }
  })
  port.onDisconnect.addListener(() => {
    const err = chrome.runtime.lastError?.message
    if (err?.includes('not found')) showError('run install.bat first')
    // the next update from a tab starts it again
    port = null
    current = null
  })
}

function setActivity(activity) {
  if (!port) connect()
  port.postMessage(activity)
}

// discord rejects strings under 2 or over 128 chars
function trim(str) {
  if (str.length > 128) return str.slice(0, 125) + '...'
  return str.padEnd(2, '\u200b')
}

function toActivity(video) {
  const activity = {
    type: 3, // watching
    status_display_type: 2, // show the title in the member list, not the app name
    details: trim(video.title),
    // the small profile card only shows two lines, so the credit goes next to the channel
    state: trim(video.channel ? `${video.channel} · ${CREDIT}` : CREDIT),
    assets: { large_image: `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg` },
    buttons: [{ label: 'Watch on YouTube', url: `https://www.youtube.com/watch?v=${video.id}` }]
  }
  if (!video.live) {
    activity.timestamps = {
      start: video.start,
      end: video.start + Math.round(video.duration * 1000 / video.rate)
    }
  }
  return activity
}

function stop(tab) {
  if (current?.tab !== tab) return
  current = null
  setActivity(null)
}

function update(video) {
  if (!video.playing) return stop(video.tab)
  // with two tabs playing, stick with whichever was started last
  if (current && current.tab !== video.tab && !video.started) return

  video.start = Math.round(Date.now() - video.time * 1000 / video.rate)

  const same = current &&
    current.id === video.id &&
    current.title === video.title &&
    current.channel === video.channel &&
    current.live === video.live &&
    current.rate === video.rate &&
    (video.live || Math.abs(current.start - video.start) < 3000)

  if (same) {
    current.tab = video.tab
    return
  }

  current = video
  setActivity(toActivity(video))
}

chrome.runtime.onMessage.addListener((msg, sender) => {
  update({ ...msg, tab: sender.tab.id })
})

chrome.tabs.onRemoved.addListener(stop)
