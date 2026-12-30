// Reflow a complete story, preserving the source page and character offset
// for every run of text. No dependence on the reader's font or screen size.
const columns = document.querySelector('#columns')
const running = document.querySelector('#running')
const viewport = document.querySelector('#viewport')

function compose(chapter, body, end) {
  columns.replaceChildren()
  const heading = document.createElement('h1')
  heading.textContent = chapter.title
  if (chapter.author) {
    const door = new Image()
    door.src = 'book/door-' + chapter.page + '.webp'
    door.alt = ''
    const author = document.createElement('small')
    author.textContent = chapter.author
    heading.prepend(door)
    heading.append(author)
  }
  columns.append(heading)
  let paragraph
  const runs = []
  for (let page = chapter.page; page <= end; page++) {
    let at = 0
    for (const [style, text] of body[page] || []) {
      if (style !== '+' || !paragraph) {
        paragraph = document.createElement('p')
        paragraph.className = style
        columns.append(paragraph)
      }
      const node = document.createTextNode(text)
      paragraph.append(node)
      runs.push({node, page, at})
      at += text.length
    }
  }
  return runs
}

function paginate(runs, page, stride) {
  const starts = [{page, at: 0}]
  const left = columns.getBoundingClientRect().left
  const range = document.createRange()
  const column = (node, i) => {
    range.setStart(node, i)
    range.setEnd(node, i + 1)
    return Math.floor((range.getBoundingClientRect().left - left + 4) / stride)
  }
  // Only search runs that cross a column boundary.
  for (const {node, page, at} of runs) {
    const last = column(node, node.length - 1)
    while (starts.length <= last) {
      let lo = 0, hi = node.length - 1
      while (lo < hi) {
        const mid = (lo + hi) >> 1
        if (column(node, mid) < starts.length) lo = mid + 1
        else hi = mid
      }
      starts.push({page, at: at + lo})
    }
  }
  return starts
}

export function layout(chapter, body, end) {
  const width = Math.floor(viewport.getBoundingClientRect().width)
  columns.style.width = width + 'px'
  columns.style.transform = ''
  const runs = compose(chapter, body, end)
  const stride = width + parseFloat(getComputedStyle(columns).columnGap)
  const starts = paginate(runs, chapter.page, stride)
  return {
    starts, end,
    indexOf({page, at}) {
      return starts.findLastIndex(pos => pos.page < page || (pos.page === page && pos.at <= at))
    },
    show(index) {
      columns.style.transform = 'translateX(' + -index * stride + 'px)'
      running.firstElementChild.textContent = chapter.title
      running.lastElementChild.textContent = (index + 1) + ' / ' + starts.length
    }
  }
}
