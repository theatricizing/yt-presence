function videoId() {
  if (location.pathname === '/watch') return new URLSearchParams(location.search).get('v')
  return location.pathname.match(/^\/shorts\/([\w-]+)/)?.[1]
}

function channelName(player) {
  // shorts keeps a few videos in the page, so look inside the one with the player
  const el = location.pathname === '/watch'
    ? document.querySelector('ytd-watch-metadata ytd-channel-name a')
    : player.closest('ytd-reel-video-renderer')?.querySelector('yt-reel-channel-bar-view-model a')
  return el?.textContent.trim() || ''
}

function getState() {
  const id = videoId()
  const player = document.querySelector(
    location.pathname === '/watch' ? '#movie_player' : '#shorts-player'
  )
  const video = player?.querySelector('video')
  if (!id || !video || video.paused || video.ended) return { playing: false }

  // currentTime belongs to the ad while one is showing
  if (player.classList.contains('ad-showing')) return null

  // title is just "YouTube" for a moment while the page loads
  const title = document.title.replace(/^\(\d+\+?\) /, '').replace(/ - YouTube$/, '')
  if (title === 'YouTube' || !video.duration) return null

  return {
    playing: true,
    id,
    title,
    channel: channelName(player),
    time: video.currentTime,
    duration: video.duration,
    rate: video.playbackRate,
    live: !!player.querySelector('.ytp-time-display.ytp-live')
  }
}

let wasPlaying = false

function update() {
  const state = getState()
  if (!state) return
  if (!state.playing && !wasPlaying) return

  state.started = state.playing && !wasPlaying
  wasPlaying = state.playing

  try {
    chrome.runtime.sendMessage(state)
  } catch {
    // extension got reloaded, this copy of the script is dead
    clearInterval(timer)
  }
}

const timer = setInterval(update, 5000)

// media events don't bubble so these need capture
for (const event of ['playing', 'pause', 'seeked', 'ratechange']) {
  document.addEventListener(event, update, true)
}
document.addEventListener('yt-navigate-finish', update)
window.addEventListener('pagehide', () => {
  if (wasPlaying) chrome.runtime.sendMessage({ playing: false })
  wasPlaying = false
})
