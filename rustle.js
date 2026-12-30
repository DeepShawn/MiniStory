// Procedural foley. The sound of paper sliding and the short impact as it
// lands are separate noise bursts, timed to the actual remaining travel.
const button = document.querySelector('#sound')
const AudioEngine = window.AudioContext || window.webkitAudioContext
let context, noise, output, enabled = false
const key = 'MiniStory:Knock:sound'
try { enabled = localStorage.getItem(key) === 'on' } catch {}
button.hidden = !AudioEngine

function sync() {
  button.title = enabled ? '关闭翻书声' : '开启翻书声'
  button.setAttribute('aria-pressed', String(enabled))
  button.querySelector('use').setAttribute('href', 'vendor/icons.svg?v=2#volume-' + (enabled ? '2' : 'x'))
  if (output) output.gain.value = enabled ? .56 : 0
}

function unlock() {
  if (!enabled || !AudioEngine) return
  if (!context) {
    context = new AudioEngine()
    output = context.createGain()
    output.connect(context.destination)
    noise = context.createBuffer(1,context.sampleRate * 2,context.sampleRate)
    const samples = noise.getChannelData(0)
    for (let i=0; i<samples.length; i++) samples[i] = 2*Math.random()-1
    sync()
  }
  if (context.state === 'suspended') context.resume().catch(() => {})
}
button.onclick = () => {
  enabled = !enabled
  unlock()
  sync()
  try { localStorage.setItem(key,enabled ? 'on' : 'off') } catch {}
}
sync()
document.addEventListener('pointerdown',unlock)
document.addEventListener('keydown',unlock)

function brush(start, length, pitch, level, attack) {
  const sound = context.createBufferSource()
  sound.buffer = noise
  const band = context.createBiquadFilter()
  band.type = 'bandpass'
  band.Q.value = 1.3
  band.frequency.setValueAtTime(pitch,start)
  band.frequency.exponentialRampToValueAtTime(pitch*.55,start+length)
  const gain = context.createGain()
  gain.gain.setValueAtTime(0,start)
  gain.gain.linearRampToValueAtTime(level,start+length*attack)
  gain.gain.exponentialRampToValueAtTime(.0001,start+length)
  sound.connect(band).connect(gain).connect(output)
  sound.start(start,Math.random(),length)
}

export function rustle(hard, milliseconds) {
  if (!enabled || !context || context.state !== 'running') return
  const now = context.currentTime, duration = milliseconds/1000
  const touch = now + duration*.89
  const pitch = hard ? 690 : 1700 + Math.random()*430
  if (duration > .1) {
    brush(now,duration*.92,pitch,.125,.35)
    brush(now+duration*.27,duration*.65,pitch*1.7,.055,.27)
    for (let i=0; i<11; i++) {
      brush(now+Math.random()*duration*.82,.045 + Math.random()*.09,pitch*(.6+Math.random()),.045,.08)
    }
  }
  brush(touch,.16,hard ? 185 : 440,hard ? .53 : .21,.05)
  brush(touch,.09,hard ? 840 : 1800,.105,.06)
}
