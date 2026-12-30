import {layout} from './text.js'
import {spread, drawPaper, pull, release, stopTurn} from './paper.js?v=2'

const $ = id => document.getElementById(id)
const storage = 'MiniStory:Knock:'
function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem(storage + key)) ?? fallback }
  catch { return fallback }
}
function save(key, value) {
  try { localStorage.setItem(storage + key, JSON.stringify(value)) }
  catch { /* Continue reading if browser storage is unavailable. */ }
}
const clamp = (value, min, max) => Math.max(min, Math.min(max, value))
const pressed = (el, value) => el.setAttribute('aria-pressed', String(value))
const body = document.body
const stage = $('stage')
const progress = $('progress')
const mobile = matchMedia('(max-width: 720px)')
let toastTimer
function notify(text) {
  clearTimeout(toastTimer)
  $('toast').textContent = text
  $('toast').classList.add('show')
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 1800)
}

const data = await fetch('book/contents.json').then(response => response.json()).catch(() => {
  $('loading').innerHTML = '书页加载失败，<a href="">重试</a> 或 <a href="Knock.pdf">打开 PDF</a>'
})
if (!data) throw new Error('Book unavailable')
$('loading').hidden = true
const {total,toc} = data
const chapterAt = n => toc.findLast(c => c.page <= n)
const caption = n => {
  if (n === 2 || n === 3) return '前环衬'
  if (n === 114 || n === 115) return '后环衬'
  if (n === 5) return '题辞'
  const c = chapterAt(n)
  return [c.title,c.author].filter(Boolean).join(' · ')
}
const prefs = load('type', {size:19, line:'1.9', font:'serif', tone:'warm'})
let marks = load('marks', [])
let ink = false, zoom = 100, pos, pages, flow, column
let currentMark
$('total').textContent = progress.max = $('pageNumber').max = total
$('pagesLabel').textContent = '/ ' + total

function linkTo({page,at,ink}) {
  const url = new URL(location.pathname, location.origin)
  url.hash = 'p=' + page + (ink ? '&mode=ink' + (at ? '&at='+at : '') : '')
  return url.href
}
function restore() {
  const params = new URLSearchParams(location.hash.slice(1))
  const saved = load('position', {page:1})
  const page = Number(params.get('p'))
  const target = Number.isInteger(page) && page >= 1 && page <= total
    ? {page, ink:params.get('mode') === 'ink', at:Number(params.get('at'))} : saved
  ink = !!target.ink
  zoom = 100
  go(target.page, target.at)
}
function updateType() {
  body.dataset.tone = prefs.tone
  body.dataset.font = prefs.font
  body.style.setProperty('--size', prefs.size + 'px')
  body.style.setProperty('--line', prefs.line)
  $('fontSize').value = prefs.size
  $('sizeValue').textContent = prefs.size
  for (const key of ['tone','font','line']) {
    for (const btn of document.querySelectorAll('[data-'+key+']')) {
      if (btn !== body) pressed(btn,btn.dataset[key] === prefs[key])
    }
  }
}
function go(page, at=0, dir=0, centerZoom=false) {
  page = clamp(page,1,total)
  const chapter = chapterAt(page)
  const textual = ink && !!(data.body[page] || (page === chapter.page && chapter.author))
  const beforeText = !!flow
  body.dataset.mode = ink ? 'ink' : 'paper'
  pressed($('paper'),!ink)
  pressed($('ink'),ink)
  $('reader').hidden = !textual
  $('desk').hidden = textual
  $('zoom').hidden = $('mobileZoom').hidden = textual
  $('settings').hidden = !textual
  $('caption').hidden = textual || zoom > 100 || stage.clientHeight - (stage.clientWidth-38)/.705 < 105
  flow = null
  if (textual) {
    stopTurn()
    let end = chapter.page + (chapter.author ? 1 : 0)
    while (data.body[end+1] && chapterAt(end+1) === chapter) end++
    flow = layout(chapter, data.body, end)
    document.querySelector('main').style.setProperty('--arrow-gap', Math.min(stage.clientWidth/2-60, $('reader').offsetWidth/2+46)+'px')
    // Keep the requested character anchored while the page boundaries move.
    // Otherwise resizing or dragging the font slider can rewind the story.
    const length = data.body[page]?.reduce((sum, run) => sum + run[1].length, 0) || 0
    const anchor = {page, at: Number.isInteger(at) && at >= 0 && at < length ? at : 0}
    if (dir < 0) showColumn(flow.starts.length - 1)
    else showColumn(flow.indexOf(anchor), anchor)
  } else {
    pos = {page,at:0,ink}
    pages = spread(page,total,ink)
    drawPaper(pages,data,jump,zoom,beforeText ? 0 : dir,centerZoom)
    update()
  }
}
function showColumn(index, anchor = flow.starts[index]) {
  column = index
  flow.show(index)
  pos = {...anchor,ink}
  pages = [pos.page]
  update()
}
function turn(dir) {
  if ($(dir < 0 ? 'prev':'next').disabled) return
  if (flow && flow.starts[column+dir]) {
    showColumn(column+dir)
    return
  }
  const page = dir < 0 ? (flow?.starts[0].page ?? pages[0])-1 : (flow?.end ?? pages.at(-1))+1
  go(spread(page,total,ink)[0],0,dir)
}
function jump(page) {
  zoom = 100
  go(page)
}
function setProgress(page) {
  progress.value = page
  progress.style.setProperty('--done', 100*(page-1)/(total-1)+'%')
  progress.setAttribute('aria-valuetext', caption(page) + '，第 ' + page + ' 页')
}
function update() {
  $('prev').disabled = pages[0] === 1
  $('next').disabled = pages.at(-1) === total
  $('count').firstElementChild.textContent = pages.join('–')
  $('caption').textContent = caption(pos.page)
  $('less').disabled = zoom <= 75
  $('more').disabled = zoom >= 300
  $('percent').textContent = zoom + '%'
  $('mobileZoom').title = zoom > 100 ? '还原缩放' : '放大书页'
  setProgress(pages[0])
  currentMark = marks.findIndex(m => flow
    ? chapterAt(m.page) === chapterAt(pos.page) && m.page <= flow.end && flow.indexOf(m) === column
    : pages.includes(m.page))
  pressed($('mark'),currentMark !== -1)
  $('book').classList.toggle('marked',currentMark !== -1 && !ink)
  $('mark').title = currentMark === -1 ? '添加书签' : '移除书签'
  save('position',pos)
  history.replaceState(null,'',linkTo(pos))
}

$('prev').onclick = () => turn(-1)
$('next').onclick = () => turn(1)
$('home').onclick = () => jump(1)
$('paper').onclick = () => { if (ink) { ink = false; jump(pos.page) } }
$('ink').onclick = () => { if (!ink) { ink = true; jump(pos.page) } }
function scale(value) {
  zoom = clamp(value,75,300)
  go(pos.page,pos.at,0,true)
}
$('less').onclick = () => scale(zoom-25)
$('more').onclick = () => scale(zoom+25)
$('percent').onclick = () => scale(100)
$('mobileZoom').onclick = () => scale(zoom === 100 ? 175 : 100)
$('full').hidden = !document.fullscreenEnabled
$('full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch { notify('当前浏览器不支持全屏') }
}
document.onfullscreenchange = () => {
  const full = document.fullscreenElement
  $('full').querySelector('use').setAttribute('href','vendor/icons.svg?v=2#' + (full ? 'minimize' : 'maximize'))
  $('full').title = full ? '退出全屏' : '全屏阅读'
}
progress.oninput = () => {
  const page = Number(progress.value)
  setProgress(page)
  $('hint').textContent = caption(page) + '  ·  ' + page
  $('hint').hidden = false
}
progress.onchange = () => {
  $('hint').hidden = true
  jump(Number(progress.value))
}
progress.onblur = () => { $('hint').hidden = true; setProgress(pages[0]) }
$('count').onclick = () => {
  $('pageNumber').value = pos.page
  $('jump').showModal()
  $('pageNumber').select()
}
$('jump').onsubmit = e => {
  e.preventDefault()
  $('jump').close()
  jump($('pageNumber').valueAsNumber)
}

$('settings').onclick = () => $('format').showModal()
function setType(key, value) {
  prefs[key] = value
  save('type',prefs)
  updateType()
  go(pos.page,pos.at)
}
$('fontSize').oninput = event => setType('size',event.target.valueAsNumber)
$('format').onclick = event => {
  const options = event.target.dataset
  for (const key of ['font','line','tone']) if (options?.[key]) setType(key, options[key])
}

$('mark').onclick = () => {
  if (currentMark === -1) {
    marks.push(pos)
    marks.sort((a,b) => a.page - b.page || a.at - b.at)
    notify('已添加到书签')
  } else {
    marks.splice(currentMark,1)
    notify('已移除书签')
  }
  save('marks',marks)
  update()
}
function list(bookmarks=false) {
  pressed($('listTab'),!bookmarks)
  pressed($('marksTab'),bookmarks)
  $('filter').hidden = bookmarks
  const query = $('search').value.trim().replaceAll(' ','')
  const items = bookmarks ? marks : toc.filter(c => (c.title+c.author).includes(query))
  const entries = $('entries')
  entries.replaceChildren()
  for (const [i,item] of items.entries()) {
    const {page} = item
    const chapter = chapterAt(page)
    const row = document.createElement('div')
    row.className = 'entry'
    row.classList.toggle('active', bookmarks ? currentMark === i : chapterAt(pos.page) === chapter)
    const link = document.createElement('button')
    if (chapter.author) {
      const door = new Image()
      door.alt = ''
      door.src = 'book/door-' + chapter.page + '.webp'
      door.loading = 'lazy'
      link.append(door)
    }
    const label = document.createElement('div')
    label.textContent = chapter.title
    if (chapter.author || bookmarks) {
      const info = document.createElement('small')
      info.textContent = bookmarks ? (item.ink ? '电子阅读' : '仿真翻页') : chapter.author
      label.append(info)
    }
    const number = document.createElement('span')
    number.textContent = page
    link.append(label,number)
    link.onclick = () => {
      $('library').close()
      zoom = 100
      if (bookmarks) ink = item.ink
      go(page,item.at)
    }
    row.append(link)
    if (bookmarks) {
      const remove = document.createElement('button')
      remove.className = 'remove'
      remove.title = '删除书签'
      remove.innerHTML = '<svg><use href="vendor/icons.svg?v=2#trash-2"/></svg>'
      remove.onclick = () => {
        marks.splice(i,1)
        save('marks',marks)
        update()
        list(true)
      }
      row.append(remove)
    }
    entries.append(row)
  }
  if (!items.length) {
    const empty = document.createElement('p')
    empty.textContent = bookmarks ? '暂无书签，点击右上角的书签图标即可添加。' : '没有找到匹配的篇目'
    entries.append(empty)
  }
  entries.scrollTop = 0
  const active = entries.querySelector('.active')
  if (active && active.offsetTop > entries.clientHeight + entries.offsetTop && !query) {
    active.scrollIntoView({block:'center'})
  }
}
$('toc').onclick = () => {
  $('search').value = ''
  $('library').showModal()
  list()
}
$('listTab').onclick = () => list()
$('marksTab').onclick = () => list(true)
$('search').oninput = () => list()

function share(fromCover) {
  pressed($('current'),!fromCover)
  pressed($('start'),fromCover)
  const target = fromCover ? {page:1} : pos
  const url = linkTo(target)
  $('shareURL').hidden = true
  $('shareURL').value = url
  $('location').textContent = fromCover ? '《敲门声》 · 封面' : caption(target.page) + ' · 第 ' + target.page + ' 页'
  const qr = window.qrcode(0,'M')
  qr.addData(url)
  qr.make()
  const count = qr.getModuleCount()
  const canvas = $('qr')
  const ctx = canvas.getContext('2d')
  canvas.width = canvas.height = (count + 8) * 18
  ctx.fillStyle = '#fff'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.fillStyle = '#102820'
  for (let i=0; i<count; i++) {
    for (let j=0; j<count; j++) {
      if (qr.isDark(i,j)) ctx.fillRect((j+4)*18,(i+4)*18,18,18)
    }
  }
  $('save').href = canvas.toDataURL()
  $('save').download = '敲门声-第' + target.page + '页.png'
}
$('share').onclick = () => {
  share(false)
  $('sharing').showModal()
}
$('start').onclick = () => share(true)
$('current').onclick = () => share(false)
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('shareURL').value)
    $('copy').lastChild.textContent = '已复制'
    setTimeout(() => $('copy').lastChild.textContent = '复制链接',1500)
  } catch {
    $('shareURL').hidden = false
    $('shareURL').select()
  }
}

document.querySelectorAll('dialog').forEach(dialog => {
  dialog.querySelector('.close').onclick = () => dialog.close()
  dialog.addEventListener('click', e => {
    const r = dialog.getBoundingClientRect()
    if (e.target === dialog && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) dialog.close()
  })
})
window.addEventListener('keydown', e => {
  if (e.altKey || e.metaKey || e.ctrlKey || document.querySelector('dialog[open]') || e.target.tagName === 'INPUT') return
  const dir = {ArrowLeft:-1,ArrowRight:1,PageDown:1,PageUp:-1}[e.key]
  if (dir) { e.preventDefault(); turn(dir) }
  if (e.key === 'Home') jump(1)
  if (e.key === 'End') jump(total)
  if (e.key === 'Escape' && zoom !== 100) scale(100)
})

let gesture
function abortGesture() {
  gesture = null
  release()
}
stage.onpointerdown = e => {
  if (!e.isPrimary || e.button !== 0 || e.target.closest('button')) { abortGesture(); return }
  gesture = {x:e.clientX, y:e.clientY, left:stage.scrollLeft, top:stage.scrollTop, time:e.timeStamp, progress:0}
  if (!ink || zoom > 100) stage.setPointerCapture(e.pointerId)
}
stage.onpointermove = e => {
  if (!gesture) return
  const dx = e.clientX-gesture.x, dy = e.clientY-gesture.y
  if (zoom > 100 && e.pointerType === 'mouse') {
    stage.scrollLeft = gesture.left - dx
    stage.scrollTop = gesture.top - dy
  } else if (!ink && zoom <= 100 && (gesture.side || (Math.abs(dx) > 6 && Math.abs(dx) > .7*Math.abs(dy)))) {
    gesture.side ||= dx < 0 ? 1 : -1
    gesture.progress = pull(gesture.side, -dx*gesture.side, gesture.y, dy)
  }
}
// Suppress inertial scrolling after a swipe without interfering with zoom.
stage.addEventListener('touchmove', e => {
  if (gesture && zoom <= 100 && e.cancelable && e.touches.length === 1 &&
      Math.abs(e.touches[0].clientX - gesture.x) > 8) e.preventDefault()
}, {passive:false})
stage.onpointercancel = abortGesture
stage.onlostpointercapture = () => { if (gesture) abortGesture() }
window.addEventListener('blur',abortGesture)
stage.onpointerup = e => {
  if (!gesture) return
  const {x,y,time,side,progress:amount} = gesture
  gesture = null
  const dx = e.clientX-x, dy = e.clientY-y
  if (zoom > 100 || window.visualViewport?.scale > 1.05) { release(); return }
  const flip = dir => {
    if ($(dir < 0 ? 'prev':'next').disabled) { release(); return }
    if (e.pointerType === 'touch') requestAnimationFrame(() => turn(dir))
    else turn(dir)
  }
  if (side && amount) {
    const flick = -side*dx > 38 && e.timeStamp-time < 330
    if (amount >= .28 || flick) flip(side)
    else release()
  } else if (!side && Math.hypot(dx,dy)<8 && !window.getSelection().toString()) {
    const where = x/stage.clientWidth
    if (flow && where > .3 && where < .7) return
    flip(pages[0] === 1 || (pages.at(-1) !== total && where > (mobile.matches ? .32 : .5)) ? 1 : -1)
  } else if (Math.abs(dx)>36 && Math.abs(dx)>Math.abs(dy)*1.3 && (!side || dx*side<0)) {
    flip(dx < 0 ? 1 : -1)
  } else release()
}
let frame
const resize = new ResizeObserver(() => {
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(() => go(pos.page,pos.at))
})
window.addEventListener('hashchange',restore)
updateType()
restore()
resize.observe(stage)
