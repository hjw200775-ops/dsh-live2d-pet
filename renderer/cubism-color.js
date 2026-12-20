/* Cubism 4.2+ multiply/screen color for pixi-live2d-display 0.4.0.
   That adapter samples the atlas and never reads drawable multiplyColors/screenColors.
   DeepSeek-chan's nose meshes are black in the atlas and take their color from these
   vectors; skipping them draws the keyhole-shaped black atlas texels.
   Shader math matches the Cubism SDK for Web model pass. Mask setup is unchanged.
   pixi-live2d-display is MIT; this file does not modify node_modules. */
(function installCubismDrawableColor(live2d) {
  if (!live2d || live2d.__dshDrawableColor) return;
  const Shader = live2d.CubismShader_WebGL;
  const Renderer = live2d.CubismRenderer_WebGL;
  if (!Shader || !Renderer) throw new Error('Cubism WebGL renderer is not loaded');
  const colorHeader = 'uniform vec4 u_multiplyColor;uniform vec4 u_screenColor;';
  const colorBody = 'c.rgb=c.rgb*u_multiplyColor.rgb;c.rgb=(c.rgb+u_screenColor.rgb*c.a)-(c.rgb*u_screenColor.rgb);';
  const vertex = 'attribute vec4 a_position;attribute vec2 a_texCoord;varying vec2 v_texCoord;uniform mat4 u_matrix;void main(){gl_Position=u_matrix*a_position;v_texCoord=a_texCoord;v_texCoord.y=1.0-v_texCoord.y;}';
  const vertexMasked = 'attribute vec4 a_position;attribute vec2 a_texCoord;varying vec2 v_texCoord;varying vec4 v_clipPos;uniform mat4 u_matrix;uniform mat4 u_clipMatrix;void main(){gl_Position=u_matrix*a_position;v_clipPos=u_clipMatrix*a_position;v_texCoord=a_texCoord;v_texCoord.y=1.0-v_texCoord.y;}';
  const fragment = 'precision mediump float;varying vec2 v_texCoord;uniform vec4 u_baseColor;uniform sampler2D s_texture0;' + colorHeader + 'void main(){vec4 c=texture2D(s_texture0,v_texCoord);' + colorBody + 'gl_FragColor=c*u_baseColor;}';
  const fragmentMasked = 'precision mediump float;varying vec2 v_texCoord;varying vec4 v_clipPos;uniform vec4 u_baseColor;uniform vec4 u_channelFlag;uniform sampler2D s_texture0;uniform sampler2D s_texture1;' + colorHeader + 'void main(){vec4 c=texture2D(s_texture0,v_texCoord);' + colorBody + 'c=c*u_baseColor;vec4 clipMask=(1.0-texture2D(s_texture1,v_clipPos.xy/v_clipPos.w))*u_channelFlag;float maskVal=clipMask.r+clipMask.g+clipMask.b+clipMask.a;gl_FragColor=c*maskVal;}';
  const fragmentInverted = 'precision mediump float;varying vec2 v_texCoord;varying vec4 v_clipPos;uniform vec4 u_baseColor;uniform vec4 u_channelFlag;uniform sampler2D s_texture0;uniform sampler2D s_texture1;' + colorHeader + 'void main(){vec4 c=texture2D(s_texture0,v_texCoord);' + colorBody + 'c=c*u_baseColor;vec4 clipMask=(1.0-texture2D(s_texture1,v_clipPos.xy/v_clipPos.w))*u_channelFlag;float maskVal=clipMask.r+clipMask.g+clipMask.b+clipMask.a;gl_FragColor=c*(1.0-maskVal);}';
  // Only rear locks receive contact shade. Alpha and Cubism masks stay intact.
  const refined=globalThis.location?.hash?.includes('-refined');
  const unshaded=new Float32Array(4);
  const shadeVertex=source=>!refined?source:'varying mediump float hairDepth;'+source.replace('gl_Position=', 'hairDepth=clamp((0.5144-a_position.y)*2.4,0.0,1.0);gl_Position=');
  const shadeFragment=source=>!refined?source:source.replace('void main(){','varying mediump float hairDepth;uniform vec4 contactShade;void main(){').replace(colorBody,colorBody+
    'float t=hairDepth*3.0;float occ=mix(contactShade.x,contactShade.y,clamp(t,0.0,1.0));occ=mix(occ,contactShade.z,clamp(t-1.0,0.0,1.0));occ=mix(occ,contactShade.w,clamp(t-2.0,0.0,1.0));c.rgb*=1.0-occ*smoothstep(0.0,0.32,hairDepth);');
  const originalGenerate = Shader.prototype.generateShaders;
  Shader.prototype.generateShaders = function generateShadersWithDrawableColor() {
    originalGenerate.call(this);
    const previous = [1, 2, 3].map(index => this._shaderSets[index] && this._shaderSets[index].shaderProgram);
    this._shaderSets[1].shaderProgram = this.loadShaderProgram(shadeVertex(vertex), shadeFragment(fragment));
    this._shaderSets[2].shaderProgram = this.loadShaderProgram(shadeVertex(vertexMasked), shadeFragment(fragmentMasked));
    this._shaderSets[3].shaderProgram = this.loadShaderProgram(shadeVertex(vertexMasked), shadeFragment(fragmentInverted));
    this._shaderSets[4].shaderProgram = this._shaderSets[7].shaderProgram = this._shaderSets[1].shaderProgram;
    this._shaderSets[5].shaderProgram = this._shaderSets[8].shaderProgram = this._shaderSets[2].shaderProgram;
    this._shaderSets[6].shaderProgram = this._shaderSets[9].shaderProgram = this._shaderSets[3].shaderProgram;
    for (const program of previous) {
      if (program) this.gl.deleteProgram(program);
    }
    const bind = (index, masked) => {
      const set = this._shaderSets[index];
      const program = set.shaderProgram;
      set.attributePositionLocation = this.gl.getAttribLocation(program, 'a_position');
      set.attributeTexCoordLocation = this.gl.getAttribLocation(program, 'a_texCoord');
      set.samplerTexture0Location = this.gl.getUniformLocation(program, 's_texture0');
      set.uniformMatrixLocation = this.gl.getUniformLocation(program, 'u_matrix');
      set.uniformBaseColorLocation = this.gl.getUniformLocation(program, 'u_baseColor');
      set.uniformMultiplyColorLocation = this.gl.getUniformLocation(program, 'u_multiplyColor');
      if(refined)set.shadeLocation=this.gl.getUniformLocation(program,'contactShade');
      set.uniformScreenColorLocation = this.gl.getUniformLocation(program, 'u_screenColor');
      if (masked) {
        set.samplerTexture1Location = this.gl.getUniformLocation(program, 's_texture1');
        set.uniformClipMatrixLocation = this.gl.getUniformLocation(program, 'u_clipMatrix');
        set.uniformChannelFlagLocation = this.gl.getUniformLocation(program, 'u_channelFlag');
      }
    };
    for (const index of [1, 4, 7]) bind(index, false);
    for (const index of [2, 3, 5, 6, 8, 9]) bind(index, true);
  };
  const originalSetup = Shader.prototype.setupShaderProgram;
  Shader.prototype.setupShaderProgram = function setupShaderProgramWithDrawableColor(renderer, textureId, vertexCount, vertexArray, indexArray, uvArray, bufferData, opacity, colorBlendMode, baseColor, isPremultipliedAlpha, matrix4x4, invertedMask) {
    originalSetup.call(this, renderer, textureId, vertexCount, vertexArray, indexArray, uvArray, bufferData, opacity, colorBlendMode, baseColor, isPremultipliedAlpha, matrix4x4, invertedMask);
    if (renderer.getClippingContextBufferForMask()) return;
    const index = renderer._drawableIndex;
    const drawables = renderer.getModel() && renderer.getModel()._model && renderer.getModel()._model.drawables;
    const multiply = drawables && drawables.multiplyColors;
    const screen = drawables && drawables.screenColors;
    const offset = index * 4;
    const multiplyColor = multiply && index >= 0 ? [multiply[offset], multiply[offset + 1], multiply[offset + 2], multiply[offset + 3]] : [1, 1, 1, 1];
    const screenColor = screen && index >= 0 ? [screen[offset], screen[offset + 1], screen[offset + 2], screen[offset + 3]] : [0, 0, 0, 1];
    const clipping = renderer.getClippingContextBufferForDraw();
    const shaderIndex = (clipping ? (invertedMask ? 2 : 1) : 0) + (colorBlendMode === 1 ? 3 : colorBlendMode === 2 ? 6 : 0) + 1;
    const set = this._shaderSets[shaderIndex];
    if (!set || set.uniformMultiplyColorLocation == null) return;
    if(set.shadeLocation)this.gl.uniform4fv(set.shadeLocation,renderer.getModel().lockShadows?.get(index)||unshaded);
    this.gl.uniform4f(set.uniformMultiplyColorLocation, multiplyColor[0], multiplyColor[1], multiplyColor[2], multiplyColor[3]);
    this.gl.uniform4f(set.uniformScreenColorLocation, screenColor[0], screenColor[1], screenColor[2], screenColor[3]);
  };
  // UVs and topology are immutable for the lifetime of a Cubism model.
  // Stream only transformed positions. Keep Core ordering and mask generation.
  function packedPass(r,n){
    const gl=r.gl,m=r.getModel(),sets=Shader.getInstance()._shaderSets;
    if(!gl.createVertexArray||!sets[9]?.shaderProgram)return false;
    const pos=sets[1].attributePositionLocation,uv=sets[1].attributeTexCoordLocation;
    if(sets.some((s,i)=>i&&(s.attributePositionLocation!==pos||s.attributeTexCoordLocation!==uv)))return false;
    let pack=r.meshPack;
    if(!pack||pack.gl!==gl){
      const meshes=[];
      let v=0,k=0;
      for(let i=0;i<n;i++){
        meshes.push({v,k});v+=m.getDrawableVertexUvs(i).length;k+=m.getDrawableVertexIndexCount(i);
      }
      const coords=new Float32Array(v),indices=new Uint16Array(k);
      const buffer=(target,data,usage)=>{
        const b=gl.createBuffer();gl.bindBuffer(target,b);gl.bufferData(target,data,usage);return b;
      };
      gl.bindVertexArray(null);
      meshes.forEach(({v,k},i)=>{
        coords.set(m.getDrawableVertexUvs(i),v);indices.set(m.getDrawableVertexIndices(i),k);
      });
      const vertices=buffer(gl.ARRAY_BUFFER,v*4,gl.STREAM_DRAW);
      const tex=buffer(gl.ARRAY_BUFFER,coords,gl.STATIC_DRAW);
      const elements=buffer(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
      pack=r.meshPack={gl,meshes,vertices,tex,elements,points:new Float32Array(v),visible:[]};
    }
    const {vertices,tex,elements,points,visible,meshes}=pack;
    visible.length=0;
    for(let j=0;j<n;j++){
      const i=r._sortedDrawableIndexList[j];
      if(!m.getDrawableDynamicFlagIsVisible(i))continue;
      visible.push(i);points.set(m.getDrawableVertices(i),meshes[i].v);
    }
    if(!visible.length)return true;
    gl.bindBuffer(gl.ARRAY_BUFFER,vertices);gl.bufferData(gl.ARRAY_BUFFER,points,gl.STREAM_DRAW);
    const color=r.getModelColor(),premul=r.isPremultipliedAlpha();
    const {multiplyColors:mul,screenColors:scr}=m._model.drawables;
    const clips=r._clippingManager?.getClippingContextListForDraw();
    // Only consecutive draws in the same program and pass share uniforms.
    // A mask pass or a program switch can overwrite the previous values.
    let lastAlpha,lastOffset,lastShade;
    const sameRGBA=(array,a,b)=>!array||(array[a]===array[b]&&array[a+1]===array[b+1]&&
      array[a+2]===array[b+2]&&array[a+3]===array[b+3]);
    let lastSet,lastBlend,lastCull,lastTex;
    gl.frontFace(gl.CCW);gl.activeTexture(gl.TEXTURE0);
    if(clips){
      gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,r._clippingManager.getColorBuffer());gl.activeTexture(gl.TEXTURE0);
    }
    for(const i of visible){
      const mesh=meshes[i],clip=clips?.[i],blend=m.getDrawableBlendMode(i);
      if(!mesh.vao){
        mesh.vao=gl.createVertexArray();gl.bindVertexArray(mesh.vao);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,elements);
        for(const [loc,b] of [[pos,vertices],[uv,tex]]){
          gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.enableVertexAttribArray(loc);
          gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,mesh.v*4);
        }
      }else gl.bindVertexArray(mesh.vao);
      const cull=m.getDrawableCulling(i);
      if(lastCull!==cull){
        if(cull)gl.enable(gl.CULL_FACE);else gl.disable(gl.CULL_FACE);
        lastCull=cull;
      }
      if(lastBlend!==blend){
        const inv=gl.ONE_MINUS_SRC_ALPHA;
        gl.blendFuncSeparate(blend===2?gl.DST_COLOR:gl.ONE,blend===1?gl.ONE:inv,blend?gl.ZERO:gl.ONE,blend?gl.ONE:inv);
        lastBlend=blend;
      }
      const set=sets[1+blend*3+(clip?(m.getDrawableInvertedMaskBit(i)?2:1):0)];
      if(lastSet!==set){
        lastOffset=undefined;
        gl.useProgram(set.shaderProgram);
        gl.uniformMatrix4fv(set.uniformMatrixLocation,false,r.getMvpMatrix().getArray());
        gl.uniform1i(set.samplerTexture0Location,0);
        if(clip)gl.uniform1i(set.samplerTexture1Location,1);
        lastSet=set;
      }
      if(clip){
        const flag=r._clippingManager.getChannelFlagAsColor(clip._layoutChannelNo);
        gl.uniform4f(set.uniformChannelFlagLocation,flag.R,flag.G,flag.B,flag.A);
        gl.uniformMatrix4fv(set.uniformClipMatrixLocation,false,clip._matrixForDraw.getArray());
      }
      const t=r._textures[m.getDrawableTextureIndices(i)]??null;
      if(t!==lastTex){gl.bindTexture(gl.TEXTURE_2D,t);lastTex=t}
      const a=color.A*m.getDrawableOpacity(i),scale=premul?a:1,o=i*4;
      const reuse=r.fusionFrame && lastOffset!==undefined;
      if(!reuse||a!==lastAlpha)
        gl.uniform4f(set.uniformBaseColorLocation,color.R*scale,color.G*scale,color.B*scale,a);
      if(!reuse||!sameRGBA(mul,o,lastOffset))
        gl.uniform4f(set.uniformMultiplyColorLocation,mul?.[o]??1,mul?.[o+1]??1,mul?.[o+2]??1,mul?.[o+3]??1);
      if(!reuse||!sameRGBA(scr,o,lastOffset))
        gl.uniform4f(set.uniformScreenColorLocation,scr?.[o]??0,scr?.[o+1]??0,scr?.[o+2]??0,scr?.[o+3]??1);
      const shade=m.lockShadows?.get(i)||unshaded;
      if(set.shadeLocation&&(!reuse||shade!==lastShade))gl.uniform4fv(set.shadeLocation,shade);
      lastAlpha=a;lastOffset=o;lastShade=shade;
      gl.drawElements(gl.TRIANGLES,m.getDrawableVertexIndexCount(i),gl.UNSIGNED_SHORT,mesh.k*2);
    }
    gl.bindVertexArray(null);gl.useProgram(null);
    return true;
  }
  const release=Renderer.prototype.release;
  Renderer.prototype.release=function(...args){
    if(this.meshPack){
      const {gl,vertices,tex,elements,meshes}=this.meshPack;
      for(const mesh of meshes)if(mesh.vao)gl.deleteVertexArray(mesh.vao);
      for(const buffer of [vertices,tex,elements])gl.deleteBuffer(buffer);
      this.meshPack=null;
    }
    return release?.apply(this,args);
  };

  /* The library's doDrawModel keeps the drawable index in a local. Mask draws happen
     inside setupClippingContext before this loop and leave _drawableIndex at -1. */
  Renderer.prototype.doDrawModel = function doDrawModelWithDrawableIndex() {
    this.preDraw();
    const drawableCount=this.getModel().getDrawableCount();
    if(!this.fusionFrame || this.preparedFrame!==this.fusionFrame){
      if(this._clippingManager)this._clippingManager.setupClippingContext(this.getModel(),this);
      const renderOrder=this.getModel().getDrawableRenderOrders();
      for(let i=0;i<drawableCount;i++)this._sortedDrawableIndexList[renderOrder[i]]=i;
      this.preparedFrame=this.fusionFrame;
    }
    if(this.fusionFrame&&packedPass(this,drawableCount))return;
    for (let i = 0; i < drawableCount; ++i) {
      const drawableIndex = this._sortedDrawableIndexList[i];
      if (!this.getModel().getDrawableDynamicFlagIsVisible(drawableIndex)) continue;
      this._drawableIndex = drawableIndex;
      this.setClippingContextBufferForDraw(this._clippingManager != null ? this._clippingManager.getClippingContextListForDraw()[drawableIndex] : null);
      this.setIsCulling(this.getModel().getDrawableCulling(drawableIndex));
      this.drawMesh(
        this.getModel().getDrawableTextureIndices(drawableIndex),
        this.getModel().getDrawableVertexIndexCount(drawableIndex),
        this.getModel().getDrawableVertexCount(drawableIndex),
        this.getModel().getDrawableVertexIndices(drawableIndex),
        this.getModel().getDrawableVertices(drawableIndex),
        this.getModel().getDrawableVertexUvs(drawableIndex),
        this.getModel().getDrawableOpacity(drawableIndex),
        this.getModel().getDrawableBlendMode(drawableIndex),
        this.getModel().getDrawableInvertedMaskBit(drawableIndex)
      );
    }
    this._drawableIndex = -1;
  };
  live2d.__dshDrawableColor = 'multiply-screen-v1';
})(window.PIXI && window.PIXI.live2d);
