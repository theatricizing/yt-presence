const net = require('net')
const path = require('path')
const { randomUUID } = require('crypto')

const HANDSHAKE = 0
const FRAME = 1
const CLOSE = 2
const PING = 3
const PONG = 4

function pipePath(i) {
  if (process.platform === 'win32') return `\\\\?\\pipe\\discord-ipc-${i}`
  const dir = process.env.XDG_RUNTIME_DIR || process.env.TMPDIR || '/tmp'
  return path.join(dir, `discord-ipc-${i}`)
}

function openPipe(i) {
  return new Promise((resolve, reject) => {
    const sock = net.connect(pipePath(i))
    sock.once('connect', () => {
      sock.off('error', reject)
      resolve(sock)
    })
    sock.once('error', reject)
  })
}

class Discord {
  constructor(clientId) {
    this.clientId = clientId
    this.sock = null
    this.ready = false
    this.activity = null
  }

  async connect() {
    // discord takes the first free number, so ptb/canary can end up on 1, 2...
    for (let i = 0; i < 10; i++) {
      try {
        this.sock = await openPipe(i)
        break
      } catch {}
    }
    if (!this.sock) return this.retry()

    let buf = Buffer.alloc(0)
    this.sock.on('data', chunk => {
      buf = Buffer.concat([buf, chunk])
      while (buf.length >= 8) {
        const len = buf.readInt32LE(4)
        if (buf.length < 8 + len) break
        this.onMessage(buf.readInt32LE(0), JSON.parse(buf.toString('utf8', 8, 8 + len)))
        buf = buf.subarray(8 + len)
      }
    })
    this.sock.on('error', () => {})
    this.sock.on('close', () => {
      if (this.ready) console.log('lost connection to discord')
      this.sock = null
      this.ready = false
      this.retry()
    })

    this.write(HANDSHAKE, { v: 1, client_id: this.clientId })
  }

  retry() {
    setTimeout(() => this.connect(), 10000)
  }

  onMessage(op, msg) {
    if (op === PING) return this.write(PONG, msg)
    if (op === CLOSE) {
      console.error('discord closed the connection:', msg.message)
      return this.sock.end()
    }
    if (msg.evt === 'READY') {
      console.log(`connected to discord as ${msg.data.user.username}`)
      this.ready = true
      if (this.activity) this.setActivity(this.activity)
    } else if (msg.evt === 'ERROR') {
      console.error('discord error:', msg.data.message)
    }
  }

  write(op, data) {
    const body = Buffer.from(JSON.stringify(data))
    const head = Buffer.alloc(8)
    head.writeInt32LE(op, 0)
    head.writeInt32LE(body.length, 4)
    this.sock.write(Buffer.concat([head, body]))
  }

  // pass null to clear it
  setActivity(activity) {
    this.activity = activity
    if (!this.ready) return
    this.write(FRAME, {
      cmd: 'SET_ACTIVITY',
      args: { pid: process.pid, activity },
      nonce: randomUUID()
    })
  }
}

module.exports = Discord
