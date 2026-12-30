const stage = document.querySelector('#stage')
const book = document.querySelector('#book')
const desk = document.querySelector('#desk')
const mobile = matchMedia('(max-width: 720px)')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const ratio = 419.527 / 595.276
const source = page => 'book/' + page + '.webp'
let preloadTimer

export function spread(page, total, ink) {
  if (ink || mobile.matches || page === 1 || page === total) return [page]
  return [page - page % 2, page - page % 2 + 1]
}

function leaf(page, side, data, jump) {
  const el = document.createElement('div')
  el.className = 'leaf ' + side
  const image = new Image()
  image.alt = '《敲门声》第 ' + page + ' 页'
  image.src = source(page)
  image.onerror = () => {
    const retry = document.createElement('button')
    retry.className = 'retry'
    retry.textContent = '书页加载失败，点击重试'
    retry.onclick = () => {
      retry.remove()
      image.src = source(page)
    }
    el.append(retry)
  }
  el.append(image)
  for (const [dest,x,y,w,h] of data.links[page] || []) {
    const link = document.createElement('button')
    link.className = 'hotspot'
    link.title = data.toc.find(c => c.page === dest).title
    link.style.cssText = 'left:'+x+'%;top:'+y+'%;width:'+w+'%;height:'+h+'%'
    link.onclick = () => jump(dest)
    el.append(link)
  }
  return el
}

function turn(before, after, dir) {
  if (reduced.matches || !dir || !before.length) return
  if (before.length !== 2 || after.length !== 2) {
    book.animate([{opacity:.5, transform:'perspective(900px) rotateY('+ dir * 14 +'deg)'}, {}], {duration:270, easing:'ease-out'})
    return
  }
  // Keep the stationary half of the previous spread beneath the turning sheet.
  const layer = document.createElement('div')
  layer.className = 'turn'
  layer.inert = true
  const sheet = document.createElement('div')
  const moving = dir > 0 ? 1 : 0
  const landing = 1 - moving
  sheet.className = dir > 0 ? 'sheet' : 'sheet reverse'
  sheet.append(before[moving], after[landing].cloneNode(true))
  const base = before[landing]
  base.style.cssText = 'position:absolute;width:50%;top:0;left:'+ landing * 50 + '%'
  layer.append(base, sheet)
  book.append(layer)
  const anim = sheet.animate([
    {transform: 'rotateY(0deg)'},
    {transform: 'rotateY('+ -dir * 180 +'deg)'}
  ], {duration:530, easing:'cubic-bezier(.27,.06,.28,1)', fill:'forwards'})
  anim.onfinish = () => layer.remove()
}

export function drawPaper(pages, data, jump, zoom, direction, centerZoom) {
  const w = stage.clientWidth, h = stage.clientHeight
  const height = Math.min(h - Math.min(72,h * .098), (w - (mobile.matches ? 38 : 212)) / (pages.length * ratio))
  const bw = Math.round(height * ratio * zoom / 100) * pages.length
  const bh = Math.round(height * zoom / 100)
  const oldX = (stage.scrollLeft + w / 2) / stage.scrollWidth
  const oldY = (stage.scrollTop + h / 2) / stage.scrollHeight
  desk.style.width = bw + 40 + 'px'
  desk.style.height = bh + (zoom > 100 ? 40 : 0) + 'px'
  book.style.width = bw + 'px'
  book.style.height = bh + 'px'
  book.classList.toggle('single', pages.length === 1)
  book.classList.toggle('zoomed', zoom > 100)
  document.querySelector('main').style.setProperty('--arrow-gap', Math.min(w/2 - 63, bw/2 + Math.min(78, w*.05)) + 'px')
  const key = pages.join()
  if (key !== book.dataset.pages) {
    const before = [...book.children].filter(el => el.classList.contains('leaf'))
    const sides = pages.length === 2 ? ['left','right'] : ['solo']
    const after = pages.map((n,i) => leaf(n,sides[i],data,jump))
    book.replaceChildren(...after)
    book.dataset.pages = key
    turn(before, after, direction)
    // Wait until scrubbing stops before fetching the following spread.
    clearTimeout(preloadTimer)
    if (!navigator.connection?.saveData) {
      preloadTimer = setTimeout(() => {
        const next = pages.at(-1) + 1
        if (next <= data.total) {
          for (const n of spread(next, data.total, document.body.dataset.mode === 'ink')) {
            const image = new Image()
            image.fetchPriority = 'low'
            image.src = source(n)
          }
        }
      }, 950)
    }
  }
  stage.scrollLeft = centerZoom ? oldX * stage.scrollWidth - w/2 : (direction === 0 ? (stage.scrollWidth-w)/2 : 0)
  stage.scrollTop = centerZoom ? oldY * stage.scrollHeight - h/2 : 0
}
