/* Source-space blur and linear-light exposure/offset, with legacy white-mix compatibility. */
(function(root){
  root.createPixelRenderer=function(onError=()=>{},maxWidth=960){
    const output=document.createElement('canvas');output.className='pixel-effects-output';output.id='pixel-effects-output';output.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';output.hidden=true;
    let disposed=false,gl,program,textures=[],buffers=[],width=0,height=0,failed=false,previous=null,uploads=0,passes=0;
    const staging=document.createElement('canvas');
    function reset(){if(previous)previous.style.opacity='';previous=null;output.hidden=true;}
    function init(){
      gl=output.getContext('webgl',{alpha:true,premultipliedAlpha:true,antialias:false,preserveDrawingBuffer:true});if(!gl)throw Error('此浏览器无法启动 GPU 特效预览');
      function shader(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
      program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,'attribute vec2 p;varying vec2 uv;void main(){uv=(p+1.)*.5;gl_Position=vec4(p,0.,1.);}'));
      gl.attachShader(program,shader(gl.FRAGMENT_SHADER,`precision highp float;
        uniform sampler2D tex;uniform vec2 delta;uniform int taps;uniform float white;uniform float exposure;uniform float lift;varying vec2 uv;
        float linearize(float c){return c<=.04045?c/12.92:pow((c+.055)/1.055,2.4);}
        float encode(float c){return c<=.0031308?c*12.92:1.055*pow(c,1./2.4)-.055;}
        void main(){vec4 c=vec4(0.);for(int i=0;i<256;i++){if(i>=taps)break;float t=taps<=1?0.:float(i)/float(taps-1)-.5;c+=texture2D(tex,clamp(uv+delta*t,vec2(0.),vec2(1.)));}
          c/=float(taps);if(c.a>0.&&(abs(exposure)>0.000001||abs(lift)>0.000001)){vec3 rgb=clamp(c.rgb/c.a,0.,1.);vec3 lin=vec3(linearize(rgb.r),linearize(rgb.g),linearize(rgb.b));lin=clamp(lin*exp2(exposure)+lift,0.,1.);c.rgb=vec3(encode(lin.r),encode(lin.g),encode(lin.b))*c.a;}c.rgb=mix(c.rgb,vec3(c.a),white);gl_FragColor=c;}`));
      gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
      const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);const loc=gl.getAttribLocation(program,'p');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
      for(let i=0;i<3;i++){const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);textures.push(t);if(i>0)buffers.push(gl.createFramebuffer());}
      output.addEventListener('webglcontextlost',e=>{e.preventDefault();if(disposed)return;failed=true;reset();onError('GPU 特效预览已中断，请刷新页面；配置仍保留。');});
    }
    function render(source,effects,W,H,parent){
      const active=(effects||[]).filter(e=>e.type==='blur'?Math.abs(e.x_px)+Math.abs(e.y_px)>1e-8:Math.abs(e.exposure_ev||0)+Math.abs(e.offset??e.amount??0)>1e-8);
      if(!source||!active.length){reset();return;}
      try{
        if(failed)return;if(!gl)init();
        const sw=source.naturalWidth||source.width,sh=source.naturalHeight||source.height;if(!sw||!sh)return;
        const w=Math.min(maxWidth,sw),h=Math.max(1,Math.round(w*sh/sw));
        if(width!==w||height!==h){width=w;height=h;output.width=w;output.height=h;gl.viewport(0,0,w,h);for(let i=1;i<3;i++){gl.bindTexture(gl.TEXTURE_2D,textures[i]);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);gl.bindFramebuffer(gl.FRAMEBUFFER,buffers[i-1]);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,textures[i],0);}}
        let upload=source;if(sw!==w||sh!==h){if(staging.width!==w||staging.height!==h){staging.width=w;staging.height=h;}const ctx=staging.getContext('2d');ctx.clearRect(0,0,w,h);ctx.drawImage(source,0,0,w,h);upload=staging;}
        gl.bindTexture(gl.TEXTURE_2D,textures[0]);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,upload);uploads++;
        let input=textures[0];for(let i=0;i<active.length;i++){const e=active[i],last=i===active.length-1,ping=i%2,x=e.type==='blur'?e.x_px/W:0,y=e.type==='blur'?-e.y_px/H:0;
          gl.bindFramebuffer(gl.FRAMEBUFFER,last?null:buffers[ping]);gl.bindTexture(gl.TEXTURE_2D,input);gl.uniform2f(gl.getUniformLocation(program,'delta'),x,y);gl.uniform1i(gl.getUniformLocation(program,'taps'),Math.min(256,Math.max(1,Math.ceil(Math.hypot(x*w,y*h))+1)));gl.uniform1f(gl.getUniformLocation(program,'white'),e.type==='flash'?(e.offset_mode==='white-mix-srgb'?e.offset:(e.amount||0)):0);gl.uniform1f(gl.getUniformLocation(program,'exposure'),e.type==='flash'?(e.exposure_ev||0):0);gl.uniform1f(gl.getUniformLocation(program,'lift'),e.type==='flash'&&e.offset_mode==='linear-add'?e.offset:0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);input=textures[ping+1];passes++;
        }
        if(parent){
          if(previous&&previous!==source)previous.style.opacity='';
          previous=source;source.style.opacity='0';
          if(output.parentNode!==parent)parent.append(output);
          output.hidden=false;output.dataset.passes=active.length;
        }
        return output;
      }catch(e){failed=true;reset();onError('特效预览失败：'+e.message);}
    }
    function dispose(){
      disposed=true;reset();
      if(gl){
        for(const texture of textures)gl.deleteTexture(texture);
        for(const buffer of buffers)gl.deleteFramebuffer(buffer);
        gl.deleteProgram(program);
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
      output.width=staging.width=0;
    }
    return {render,reset,dispose,stats:()=>({uploads,passes,failed}),canvas:output};
  };
})(window);
