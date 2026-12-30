// The sheet is parameterized in page widths, measured from the bound edge.
// A tilted cylinder lets a corner lift before the rest of the page. Integrating
// its tangent preserves distances along the paper, including the two flat ends.
const vertex = `
  attribute vec2 uv;
  uniform vec2 axis;
  uniform float radius, bend, side, aspect;
  varying vec2 paper;
  varying vec3 normal;
  varying float height;
  const float PI = 3.14159265;

  vec2 arc(float distance) {
    float a = clamp(distance / radius, 0., PI);
    return radius * vec2(sin(a), 1. - cos(a))
      + (distance - radius * a) * vec2(cos(a), sin(a));
  }

  void main() {
    vec2 p = vec2(uv.x, (uv.y - .5) * aspect);
    // When the bend reaches the binding, its axis is parallel to the spine.
    float d = dot(p, axis) - .5 * aspect * abs(axis.y);
    float angle = clamp((d - bend) / radius, 0., PI);
    vec2 roll = arc(d - bend) - arc(-bend);
    p += axis * (roll.x - d);
    float z = roll.y;
    float facing = cos(angle);
    normal = vec3(-sin(angle) * axis * vec2(side, 1.), facing);
    height = z;
    paper = uv;
    // Match the slightly bowed head and tail of the open book at rest.
    p.y *= 1. - (.018 - .046 * uv.x + .042 * uv.x * uv.x) * max(0., 1. - 4. * z);
    gl_Position = vec4(p.x * side / 1.1, -p.y / (aspect * .625), -.55 * z, 1. - .135 * z);
  }
`

const fragment = `
  precision highp float;
  varying vec2 paper;
  varying vec3 normal;
  varying float height;
  uniform float side;
  uniform sampler2D front, back;
  void main() {
    bool recto = gl_FrontFacing == (side > 0.);
    vec2 uv = paper;
    if (recto != (side > 0.)) uv.x = 1. - uv.x;
    vec3 printColor = recto ? texture2D(front,uv,-.55).rgb : texture2D(back,uv,-.55).rgb;
    vec3 n = normalize(normal) * (recto ? 1. : -1.);
    float diffuse = dot(n, normalize(vec3(-.52,-.45,1.)));
    float light = .675 + .375 * max(0.,diffuse) + .047 * height;
    float gloss = pow(max(0.,dot(n,normalize(vec3(-.28,-.21,1.)))),24.);
    float gutter = .32 * exp(-paper.x * 28.) + .12 * exp(-paper.x * 8.);
    vec3 color = printColor * vec3(1.,.992,.965) * light * (1.-gutter);
    gl_FragColor = vec4(color + .045 * gloss, 1.);
  }
`

function createRenderer() {
  const canvas = document.createElement('canvas')
  canvas.className = 'curl'
  const gl = canvas.getContext('webgl2', {alpha:true, antialias:true})
  if (!gl) return null
  const program = gl.createProgram()
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader,source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) {console.error(gl.getShaderInfoLog(shader));return null}
    gl.attachShader(program,shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) {console.error(gl.getProgramInfoLog(program));return null}
  gl.useProgram(program)
  gl.enable(gl.DEPTH_TEST)

  const uniforms = {}
  for (const key of ['front','back','bend','radius','axis','side','aspect']) {
    uniforms[key] = gl.getUniformLocation(program,key)
  }
  const cols = 112, rows = 80
  const vertices = [], indices = []
  for (let j=0; j<=rows; j++) {
    for (let i=0; i<=cols; i++) {
      vertices.push(i/cols,j/rows)
      if (i===cols || j===rows) continue
      const n = j*(cols+1) + i
      indices.push(n,n+cols+1,n+1, n+1,n+cols+1,n+cols+2)
    }
  }
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW)
  const uv = gl.getAttribLocation(program,'uv')
  gl.enableVertexAttribArray(uv)
  gl.vertexAttribPointer(uv,2,gl.FLOAT,false,0,0)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer())
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),gl.STATIC_DRAW)

  for (let i=0; i<2; i++) {
    gl.activeTexture(gl.TEXTURE0+i)
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
    gl.uniform1i(i ? uniforms.back : uniforms.front,i)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  }

  // Use a single, bounded pair of textures for the entire book.
  const scratch = document.createElement('canvas')
  const ctx = scratch.getContext('2d',{alpha:false,willReadFrequently:true})
  let width, side
  function prepare(w,h,dir,front,back) {
    width = w
    side = dir
    const scale = Math.min(devicePixelRatio,2,1280/w)
    canvas.width = Math.round(2.2*w*scale)
    canvas.height = Math.round(1.25*h*scale)
    gl.viewport(0,0,canvas.width,canvas.height)
    gl.uniform1f(uniforms.aspect,h/w)
    gl.uniform1f(uniforms.side,dir)
    scratch.width = Math.min(1300,Math.ceil(w*scale*1.65))
    scratch.height = Math.round(scratch.width*h/w)
    for (const [i,image] of [front,back].entries()) {
      ctx.drawImage(image,0,0,scratch.width,scratch.height)
      gl.activeTexture(gl.TEXTURE0+i)
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,scratch)
      gl.generateMipmap(gl.TEXTURE_2D)
    }
  }

  function paint(t, corner) {
    // Solve for the fold location from the horizontal position of the finger.
    // Taper the tilt to zero before the bend can pull on the binding.
    const tilt = corner * .67 * Math.max(0,1 - t/.43) ** 1.8
    const nx = 1/Math.hypot(1,tilt)
    const r = .012 + .42 * (1 - Math.cos(Math.PI*t)) * .5 + .20 * Math.sin(Math.PI*t)**2
    const arcX = d => {
      const a = Math.min(Math.PI,Math.max(0,d/r))
      return r*Math.sin(a) + (d - r*a)*Math.cos(a)
    }
    let lo = -Math.PI*r, hi = nx
    for (let i=0; i<16; i++) {
      const mid = (lo+hi)*.5
      const tip = 1 + nx * (arcX(nx-mid)-arcX(-mid)-nx)
      if (tip < 1 - 2*t) lo = mid
      else hi = mid
    }
    gl.uniform2f(uniforms.axis,nx,tilt*nx)
    gl.uniform1f(uniforms.radius,r)
    gl.uniform1f(uniforms.bend,(lo+hi)/2)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.drawElements(gl.TRIANGLES,indices.length,gl.UNSIGNED_SHORT,0)

    const lift = Math.sin(t*Math.PI) * width
    const dx = Math.round((.037 - .015*side)*lift)
    canvas.style.filter = 'drop-shadow('+dx+'px '+Math.round(.025*lift)+'px '+Math.round(2+.033*lift)+'px #21160960)'
  }
  return {canvas,prepare,paint, lost:() => gl.isContextLost()}
}

let renderer
export function warmUp() {
  if (renderer === undefined || renderer?.lost()) renderer = createRenderer()
}
export function curledSheet(width,height,side,front,back) {
  warmUp()
  if (!renderer) return null
  renderer.prepare(width,height,side,front,back)
  return renderer
}
