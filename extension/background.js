// keep in sync with config.json
const PORT = 6473

function send(data) {
  return fetch(`http://127.0.0.1:${PORT}`, {
    method: 'POST',
    body: JSON.stringify(data)
  }).catch(() => {}) // helper isn't running
}

chrome.runtime.onMessage.addListener((msg, sender) => {
  send({ ...msg, tab: sender.tab.id })
})

chrome.tabs.onRemoved.addListener(tab => {
  send({ tab, playing: false })
})
