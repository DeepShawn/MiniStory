import {rustle} from './rustle.js'
import {curledSheet, warmUp} from './curl.js'

const stage = document.querySelector('#stage')
const book = document.querySelector('#book')
const desk = document.querySelector('#desk')
const mobile = matchMedia('(max-width: 720px)')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const ratio = 419.527 / 595.276
const source = page => 'book/' + page + '.webp'
const mix = (a,b,t) => a + (b-a)*t
const limit = t => Math.max(0,Math.min(t,1))
let view, motion, preloadTimer
const nearby = new Map()

export function spread(page, total, ink) {
  if (ink || mobile.matches || page === 1 || page === total) return [page]
  return [page - page % 2, page - page % 2 + 1]
}

function volume(pages, data, jump, zoom, ink) {
  const w = stage.clientWidth, h = stage.clientHeight
  const closed = !ink && (pages.includes(1) || pages.includes(data.total))
  const face = closed ? (pages[0] === 1 ? 'front' : 'back') : pages.length === 2 ? 'spread' : 'single'
  const margin = mobile.matches ? (closed ? 58 : 40) : 212
  const lift = closed ? .142 : .112
  const height = Math.min(h - Math.min(110,h * lift), (w - margin) / (pages.length * ratio))
  const pw = Math.round(height * ratio * zoom / 100), ph = Math.round(height * zoom / 100)
  return {pages,data,jump,zoom,ink,closed,face,pw,ph}
}

function frameFor(v, node = document.createElement('div')) {
  const {pw,ph,face,pages,zoom} = v
  node.className = 'volume ' + face + (zoom > 100 ? ' zoomed' : '')
  node.style.width = pw * pages.length + 'px'
  node.style.height = ph + 'px'
  node.style.setProperty('--unit',pw / 100 + 'px')
  return node
}

// Each side has a board, a block of page edges and a single printed leaf.
function folio(v, page, side) {
  const {data,jump} = v
  const el = document.createElement('div')
  el.className = 'folio ' + side
  const share = (page - 1) / (data.total - 1)
  const stack = side === 'left' ? share : side === 'right' ? 1-share : 1
  el.style.setProperty('--depth', (1.1 + 2.3*stack).toFixed(2))
  const leaf = document.createElement('div')
  leaf.className = 'leaf'
  const image = new Image()
  image.alt = '《敲门声》第 ' + page + ' 页'
  image.draggable = false
  image.onerror = () => {
    const retry = document.createElement('button')
    retry.className = 'retry'
    retry.textContent = '书页加载失败，点击重试'
    retry.onclick = () => {
      retry.remove()
      image.src = source(page)
    }
    leaf.append(retry)
  }
  image.src = source(page)
  leaf.append(image)
  for (const [dest,x,y,w,h] of data.links[page] || []) {
    const link = document.createElement('button')
    link.className = 'hotspot'
    link.title = data.toc.find(c => c.page === dest).title
    link.style.cssText = 'left:'+x+'%;top:'+y+'%;width:'+w+'%;height:'+h+'%'
    link.onclick = () => jump(dest)
    leaf.append(link)
  }
  el.append(leaf)
  return el
}

function faceSheet(plane, front, back, side) {
  const sheet = document.createElement('div')
  sheet.className = 'board ' + (side < 0 ? 'reverse' : '')
  sheet.append(front)
  if (back) sheet.append(back)
  plane.append(sheet)
  return (angle, lift) => {
    sheet.style.transform = 'perspective('+ plane.style.getPropertyValue('--distance') +') rotateY('+ -side*angle +'deg)'
    sheet.style.setProperty('--shade', .24 * lift)
  }
}

// The boards are rigid. As the book opens, the spine moves to the center
// and the endpaper appears on the back of the board.
function hinged(layer, from, to) {
  const closed = from.closed ? from : to
  const open = from.closed ? to : from
  const side = closed.face === 'front' ? 1 : -1
  const single = open.pages.length === 1
  const base = frameFor(open)
  const under = folio(open, side === 1 ? open.pages.at(-1) : open.pages[0],
    single ? 'solo' : side === 1 ? 'right' : 'left')
  base.classList.add('hinged')
  if (side === 1) base.style.justifyContent = 'flex-end'
  under.classList.add('under')
  const cast = document.createElement('div')
  cast.className = side === 1 ? 'cast' : 'cast reverse'
  base.append(under,cast)
  base.style.transformOrigin = (single ? 50 : side === 1 ? 75 : 25) + '% 50%'
  base.style.setProperty('--distance',open.pw * 8 + 'px')
  const recto = folio(closed, closed.pages[0], closed.face)
  const verso = single ? null : folio(open, side === 1 ? open.pages[0] : open.pages[1], side === 1 ? 'left' : 'right')
  const rotate = faceSheet(base,recto,verso,side)
  layer.replaceChildren(base)
  return t => {
    const s = from.closed ? t : 1-t
    const lift = Math.sin(Math.PI*s)
    const dx = single ? 0 : -side * (1-s) * open.pw / 2
    const scale = mix(closed.pw/open.pw,1,s)
    const tilt = 1-s
    base.style.transform = 'translateX('+dx+'px) perspective(1900px) rotateX('+5*tilt+'deg) rotateY('+
      -side*5*tilt+'deg) rotateZ('+-side*2*tilt+'deg) scale('+scale+')'
    const angle = s * (single ? 1.6 : Math.PI)
    cast.style.transform = 'scaleX(' + (Math.cos(angle)+.24*side*Math.sin(angle)) + ')'
    cast.style.opacity = .38*lift
    under.style.setProperty('--shade',.25 * (1-s)**2)
    rotate(s * (single ? 92 : 180),lift)
  }
}

function flexible(layer, from, to, side, images) {
  const single = from.pages.length === 1
  const base = frameFor(from)
  const current = side === 1 ? from.pages.at(-1) : from.pages[0]
  const reverse = side === 1 ? to.pages[0] : to.pages.at(-1)
  if (single) {
    base.append(folio(to,reverse,'solo'))
  } else {
    const left = side === 1 ? from : to
    const right = side === 1 ? to : from
    base.append(folio(left,left.pages[0],'left'),folio(right,right.pages[1],'right'))
  }
  layer.replaceChildren(base)
  const {pw,ph} = from
  const sheet = curledSheet(pw,ph,side,images.get(current),images.get(reverse))
  if (!sheet) {
    // Flat two-sided fallback for devices without hardware acceleration.
    base.style.setProperty('--distance',pw * 8 + 'px')
    const sourceLeaf = folio(from,current,side === 1 ? 'right' : 'left')
    const reverseLeaf = folio(to,reverse,side === 1 ? 'left' : 'right')
    const rotate = faceSheet(base,sourceLeaf,single ? null : reverseLeaf,side)
    return t => rotate((single ? 92 : 180)*t, Math.sin(Math.PI*t))
  }
  if (single) base.classList.add(side > 0 ? 'curl-next' : 'curl-prev')
  base.append(sheet.canvas)
  return (t,corner) => sheet.paint(t,corner)
}

export function stopTurn() {
  if (!motion) return
  cancelAnimationFrame(motion.raf)
  clearTimeout(motion.timeout)
  motion.layer.remove()
  motion = null
  book.style.opacity = ''
  desk.classList.remove('turning','case-turn')
}

function start(side, corner) {
  stopTurn()
  if (!view || view.ink || view.zoom > 100 || reduced.matches) return
  const from = view
  const {pages,data,jump,zoom} = from
  const dest = side === 1 ? pages.at(-1)+1 : pages[0]-1
  if (dest < 1 || dest > data.total) return
  const to = volume(spread(dest,data.total,false),data,jump,zoom,false)
  const hard = from.closed || to.closed
  const layer = document.createElement('div')
  layer.className = 'motion'
  layer.inert = true
  const hold = book.cloneNode(true)
  hold.removeAttribute('id')
  layer.append(hold)
  desk.append(layer)
  desk.classList.add('turning')
  desk.classList.toggle('case-turn',hard)
  book.style.opacity = '0'
  const m = motion = {layer,side,corner,hard,progress:0,goal:null,raf:0}
  // Do not expose a blank reverse when the next page is still downloading.
  const sheetPages = [...pages,...to.pages]
  const images = sheetPages.map(page => {
    if (nearby.has(page)) return nearby.get(page)
    const image = new Image()
    image.src = source(page)
    return image.decode().then(() => image)
  })
  m.timeout = setTimeout(() => { if (motion === m) stopTurn() },2400)
  Promise.all(images).then(decoded => {
    if (motion !== m) return
    clearTimeout(m.timeout)
    const textures = new Map(sheetPages.map((page,i) => [page,decoded[i]]))
    m.paint = hard ? hinged(layer,from,to) : flexible(layer,from,to,side,textures)
    m.paint(m.progress,m.corner)
    if (m.goal !== null) settle(m.goal)
  }).catch(() => { if (motion === m) stopTurn() })
  return m
}

function settle(goal) {
  const m = motion
  if (!m) return
  m.goal = goal
  if (!m.paint) {
    if (!goal) stopTurn()
    return
  }
  cancelAnimationFrame(m.raf)
  const from = m.progress
  const duration = (goal ? (m.hard ? 900 : 735) : 470) * Math.sqrt(Math.abs(goal-from))
  if (goal) rustle(m.hard,duration)
  const start = performance.now()
  function animate(now) {
    if (motion !== m) return
    const time = limit((now-start)/duration)
    if (time >= 1 || !duration) { stopTurn(); return }
    const eased = goal && from < .08 ? .5 - Math.cos(Math.PI*time)/2 : 1 - (1-time)**2
    m.progress = mix(from,goal,eased)
    m.paint(m.progress,m.corner)
    m.raf = requestAnimationFrame(animate)
  }
  m.raf = requestAnimationFrame(animate)
}

export function pull(side,distance,originY,dy) {
  if (!view || view.ink || reduced.matches || view.zoom > 100) return 0
  const corner = Math.max(-1,Math.min(1,(originY - book.getBoundingClientRect().top)/view.ph * 2 - 1 - dy/view.pw))
  if (motion?.side !== side || motion.goal !== null) start(side,corner)
  const m = motion
  if (!m) return 0
  m.corner = corner
  m.progress = limit(distance/(view.pw*(m.hard || mobile.matches ? 1.03 : 1.9)))
  if (m.paint) {
    cancelAnimationFrame(m.raf)
    m.raf = requestAnimationFrame(() => m.paint(m.progress,m.corner))
  }
  return m.progress
}
export function release() {
  if (motion?.goal === null) settle(0)
}

function preload(pages, total, ink) {
  clearTimeout(preloadTimer)
  if (navigator.connection?.saveData || ink) return
  preloadTimer = setTimeout(() => {
    if (!reduced.matches) warmUp()
    const keep = new Set(pages)
    for (const n of [pages.at(-1)+1,pages[0]-1]) {
      if (n < 1 || n > total) continue
      for (const page of spread(n,total,false)) {
        keep.add(page)
        if (nearby.has(page)) continue
        const img = new Image()
        img.fetchPriority = 'low'
        img.src = source(page)
        const decoded = img.decode().then(() => img)
        nearby.set(page, decoded)
        decoded.catch(() => { if (nearby.get(page) === decoded) nearby.delete(page) })
      }
    }
    for (const n of nearby.keys()) if (!keep.has(n)) nearby.delete(n)
  }, 230)
}

export function drawPaper(pages, data, jump, zoom, direction, centerZoom) {
  const ink = document.body.dataset.mode === 'ink'
  const next = volume(pages,data,jump,zoom,ink)
  const {pw,ph,face} = next
  const w = stage.clientWidth, h = stage.clientHeight
  const bw = pw * pages.length
  const oldX = (stage.scrollLeft + w / 2) / stage.scrollWidth
  const oldY = (stage.scrollTop + h / 2) / stage.scrollHeight
  if (!direction || ink || zoom>100) stopTurn()
  else {
    if (motion?.side !== direction || motion.goal !== null) start(direction,.84)
    settle(1)
  }
  desk.style.width = bw + 40 + 'px'
  desk.style.height = ph + (zoom > 100 ? 40 : 0) + 'px'
  frameFor(next,book)
  document.querySelector('main').style.setProperty('--arrow-gap',Math.min(w/2 - 63,bw/2 + Math.min(78,w*.05))+'px')
  if (pages.join() !== book.dataset.pages || view?.face !== face) {
    const sides = pages.length === 2 ? ['left','right'] : [next.closed ? face : 'solo']
    book.replaceChildren(...pages.map((n,i) => folio(next,n,sides[i])))
    book.dataset.pages = pages.join()
    preload(pages,data.total,ink)
  }
  view = next
  stage.scrollLeft = centerZoom ? oldX * stage.scrollWidth - w/2 : (direction === 0 ? (stage.scrollWidth-w)/2 : 0)
  stage.scrollTop = centerZoom ? oldY * stage.scrollHeight - h/2 : 0
}
