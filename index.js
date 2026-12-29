const http = require('http')
const Discord = require('./discord')
const { clientId, port } = require('./config.json')

if (!clientId) {
  console.error('No clientId in config.json. Make an app at https://discord.com/developers/applications and paste its application id there.')
  process.exit(1)
}

const discord = new Discord(clientId)
let current = null
let lastSeen = 0

// discord rejects strings under 2 or over 128 chars
function trim(str) {
  if (str.length > 128) return str.slice(0, 125) + '...'
  return str.padEnd(2, '\u200b')
}

function toActivity(video) {
  const url = `https://www.youtube.com/watch?v=${video.id}`
  const activity = {
    type: 3, // watching
    status_display_type: 2, // show the title in the member list, not the app name
    details: trim(video.title),
    assets: {
      large_image: `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`,
      large_text: 'yt-presence, by aero!' // shows up as the third line
    },
    buttons: [{ label: 'Watch on YouTube', url }]
  }
  if (video.channel) activity.state = trim(video.channel)
  if (!video.live) {
    activity.timestamps = {
      start: video.start,
      end: video.start + Math.round(video.duration * 1000 / video.rate)
    }
  }
  return activity
}

function clear() {
  if (!current) return
  current = null
  discord.setActivity(null)
}

function update(video) {
  if (!video.playing) {
    if (current?.tab === video.tab) clear()
    return
  }
  // with two tabs playing, stick with whichever was started last
  if (current && current.tab !== video.tab && !video.started) return

  lastSeen = Date.now()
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

  if (current?.id !== video.id) console.log(`${video.title} - ${video.channel}`)
  current = video
  discord.setActivity(toActivity(video))
}

const server = http.createServer((req, res) => {
  // otherwise any website could post here and change your status
  const origin = req.headers.origin || ''
  if (req.method !== 'POST' || !origin.startsWith('chrome-extension://')) {
    res.writeHead(403).end()
    return
  }

  let body = ''
  req.on('data', chunk => { body += chunk })
  req.on('end', () => {
    try {
      update(JSON.parse(body))
      res.writeHead(204).end()
    } catch (err) {
      console.error('bad update:', err.message)
      res.writeHead(400).end()
    }
  })
})

// in case the browser crashed or got killed and never told us it stopped
setInterval(() => {
  if (Date.now() - lastSeen > 90000) clear()
}, 10000)

server.listen(port, '127.0.0.1', () => {
  console.log(`listening on ${port}`)
  discord.connect()
})
