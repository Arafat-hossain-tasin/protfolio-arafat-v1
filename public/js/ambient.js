(() => {
  const canvas = document.createElement('canvas');
  canvas.className = 'ambient-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, powerPreference: 'low-power' });
  if (!gl) return;
  const vertexSource = `attribute vec2 p; void main(){gl_Position=vec4(p,0.,1.);}`;
  const fragmentSource = `precision mediump float;
    uniform vec2 res; uniform vec2 mouse; uniform float time;
    void main(){
      vec2 uv=gl_FragCoord.xy/res; vec2 q=uv; q.x*=res.x/res.y;
      float t=time*.22; float horizon=.36 + .025*sin(q.x*1.2+t*.5);
      float d=q.y-horizon;
      float wave=sin(q.x*3.1+t + sin(q.x*1.4-t*.45)*.65)*.055
                + sin(q.x*5.7-t*.72)*.022 + sin(q.x*1.55+t*.38)*.07;
      float phase=d-wave;
      float band=exp(-abs(phase)*18.0);
      float fine=exp(-abs(phase+sin(q.x*8.0+t)*.008)*52.0);
      float haze=exp(-abs(d-wave*.55)*3.2);
      float glow=exp(-length(vec2((q.x-res.x/res.y*.52)*.72,d+.08))*2.4);
      vec3 deep=vec3(.006,.018,.04);
      vec3 blue=vec3(.015,.075,.18);
      vec3 cyan=vec3(.09,.27,.5);
      vec3 col=mix(deep,blue,clamp(haze*.52+band*.75,0.,.9));
      col=mix(col,cyan,clamp(fine*.48+band*.12,0.,.55));
      col+=vec3(.01,.04,.12)*glow*(.35+haze*.3);
      float fade=smoothstep(.0,.22,uv.y)*(1.0-smoothstep(.82,1.0,uv.y));
      vec2 grid=gl_FragCoord.xy/34.0; vec2 cell=fract(grid)-.5;
      float dotMask=1.0-smoothstep(.075,.13,length(cell));
      float mouseGlow=exp(-length(uv-mouse)*5.0);
      float dotPulse=.10+.08*(.5+.5*sin(time*.7+floor(grid.x)*.35+floor(grid.y)*.27));
      float dots=dotMask*(dotPulse+mouseGlow*.42);
      col=mix(col,vec3(.25,.57,1.0),clamp(dots*.7,0.,.5));
      float alpha=clamp((haze*.35+band*.65+glow*.32)*fade*.58+dots*.25,0.,.62);
      gl_FragColor=vec4(col,alpha);
    }`;
  function shader(type, source){const item=gl.createShader(type);gl.shaderSource(item,source);gl.compileShader(item);if(!gl.getShaderParameter(item,gl.COMPILE_STATUS)){gl.deleteShader(item);return null;}return item;}
  const vs=shader(gl.VERTEX_SHADER,vertexSource), fs=shader(gl.FRAGMENT_SHADER,fragmentSource);
  if(!vs||!fs)return;
  const program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))return;
  gl.useProgram(program);
  const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  const loc=gl.getAttribLocation(program,'p');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
  const res=gl.getUniformLocation(program,'res'), tm=gl.getUniformLocation(program,'time'), mouseLoc=gl.getUniformLocation(program,'mouse');let start=performance.now(),frame=0,dpr=1,pointer=[-10,-10];
  function resize(){dpr=Math.min(devicePixelRatio||1,1.5);canvas.width=Math.round(innerWidth*dpr);canvas.height=Math.round(innerHeight*dpr);canvas.style.width=`${innerWidth}px`;canvas.style.height=`${innerHeight}px`;gl.viewport(0,0,canvas.width,canvas.height);gl.uniform2f(res,canvas.width,canvas.height);}
  addEventListener('pointermove',e=>{pointer=[e.clientX/innerWidth,1-e.clientY/innerHeight]},{passive:true});addEventListener('pointerleave',()=>{pointer=[-10,-10]});
  function draw(now){gl.uniform1f(tm,(now-start)/1000);gl.uniform2f(mouseLoc,pointer[0],pointer[1]);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);if(!document.hidden)frame=requestAnimationFrame(draw);}
  function updateVisibility() {
    cancelAnimationFrame(frame);
    if (!document.hidden && document.body.classList.contains('portfolio-home')) {
      resize();
      frame = requestAnimationFrame(draw);
    }
  }
  addEventListener('resize', resize, { passive: true });
  addEventListener('portfolio:page', updateVisibility);
  document.addEventListener('visibilitychange', updateVisibility);
  updateVisibility();
})();
