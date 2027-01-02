"""Optional native GLES verifier for the virtual optical shaders (not browser evidence).
Usage: python examples/virtual-lighting/optical-native.py [width height]
Requires Mesa EGL/GLES and Pillow. Outputs untracked PNG files to optical-evidence/.
"""
import ctypes as C, json, os, subprocess, time
from pathlib import Path
from PIL import Image, ImageDraw
os.environ.setdefault('EGL_PLATFORM','surfaceless')
e=C.CDLL('libEGL.so.1'); g=C.CDLL('libGLESv2.so.2')
I=C.c_int; U=C.c_uint; F=C.c_float; P=C.c_void_p; S=C.c_char_p
def fn(lib,name,restype,*args):
    f=getattr(lib,name); f.restype=restype; f.argtypes=list(args); return f
getd=fn(e,'eglGetDisplay',P,P); init=fn(e,'eglInitialize',U,P,C.POINTER(I),C.POINTER(I))
choose=fn(e,'eglChooseConfig',U,P,C.POINTER(I),C.POINTER(P),I,C.POINTER(I))
surface=fn(e,'eglCreatePbufferSurface',P,P,P,C.POINTER(I))
context=fn(e,'eglCreateContext',P,P,P,P,C.POINTER(I))
current=fn(e,'eglMakeCurrent',U,P,P,P,P)
W,H=map(int, __import__("sys").argv[1:3]) if len(__import__("sys").argv)>2 else (1280,720)
d=getd(None); major=I(); minor=I(); assert init(d,C.byref(major),C.byref(minor))
cfg=P(); num=I(); attrs=(I*13)(0x3033,1,0x3040,0x40,0x3024,8,0x3023,8,0x3022,8,0x3021,8,0x3038)
assert choose(d,attrs,C.byref(cfg),1,C.byref(num)) and num.value
s=surface(d,cfg,(I*5)(0x3057,W,0x3056,H,0x3038)); ctx=context(d,cfg,None,(I*3)(0x3098,3,0x3038));assert s and ctx and current(d,s,s,ctx)
glstr=fn(g,'glGetString',S,U);print(glstr(0x1F02).decode(),glstr(0x1F01).decode())
create=fn(g,'glCreateShader',U,U); source=fn(g,'glShaderSource',None,U,I,C.POINTER(S),C.POINTER(I)); compile_=fn(g,'glCompileShader',None,U); getsh=fn(g,'glGetShaderiv',None,U,U,C.POINTER(I)); shlog=fn(g,'glGetShaderInfoLog',None,U,I,C.POINTER(I),P)
def shader(kind,code):
    sh=create(kind); src=S(code.encode()); source(sh,1,C.byref(src),None);compile_(sh);ok=I();getsh(sh,0x8B81,C.byref(ok))
    if not ok.value:
        buf=C.create_string_buffer(8192);shlog(sh,8192,None,buf);raise RuntimeError(buf.value.decode())
    return sh
cp=fn(g,'glCreateProgram',U); attach=fn(g,'glAttachShader',None,U,U);link=fn(g,'glLinkProgram',None,U);gp=fn(g,'glGetProgramiv',None,U,U,C.POINTER(I));plog=fn(g,'glGetProgramInfoLog',None,U,I,C.POINTER(I),P);use=fn(g,'glUseProgram',None,U)
def program(v,f):
    p=cp();attach(p,shader(0x8B31,v));attach(p,shader(0x8B30,f));link(p);ok=I();gp(p,0x8B82,C.byref(ok))
    if not ok.value:
        buf=C.create_string_buffer(8192);plog(p,8192,None,buf);raise RuntimeError(buf.value.decode())
    return p
loc=fn(g,'glGetUniformLocation',I,U,S); u1=fn(g,'glUniform1f',None,I,F); ui=fn(g,'glUniform1i',None,I,I); u2=fn(g,'glUniform2f',None,I,F,F)
arr={n:fn(g,'glUniform'+str(n)+'fv',None,I,I,C.POINTER(F)) for n in [1,3,4]}
def values(p,name,n,v):arr[n](loc(p,name.encode()),len(v)//n,(F*len(v))(*v))
def scalar(p,name,v):u1(loc(p,name.encode()),v)
def integer(p,name,v):ui(loc(p,name.encode()),v)
gen=fn(g,'glGenTextures',None,I,C.POINTER(U)); bind=fn(g,'glBindTexture',None,U,U); param=fn(g,'glTexParameteri',None,U,U,I); image=fn(g,'glTexImage2D',None,U,I,I,I,I,I,U,U,P)
root=Path(__file__).resolve().parent
data=json.loads(subprocess.check_output(['node',str(root/'optical-native-data.mjs'),str(W),str(H)]))
sp=program(data['shaders']['spriteVertex'],data['shaders']['spriteFragment'])
sc=program(data['shaders']['screenVertex'],data['shaders']['screenFragment'])
genfb=fn(g,'glGenFramebuffers',None,I,C.POINTER(U)); bindfb=fn(g,'glBindFramebuffer',None,U,U)
attachtex=fn(g,'glFramebufferTexture2D',None,U,U,U,U,I); checkfb=fn(g,'glCheckFramebufferStatus',U,U)
def target(w,h):
    tex=U();gen(1,C.byref(tex));bind(0x0DE1,tex)
    for name,value in [(0x2801,0x2601),(0x2800,0x2601),(0x2802,0x812F),(0x2803,0x812F)]:param(0x0DE1,name,value)
    image(0x0DE1,0,0x881A,w,h,0,0x1908,0x140B,None)
    fb=U();genfb(1,C.byref(fb));bindfb(0x8D40,fb);attachtex(0x8D40,0x8CE0,0x0DE1,tex,0)
    assert checkfb(0x8D40)==0x8CD5,'RGBA16F framebuffer unavailable'
    return fb,tex,w,h
divisor=data['divisor'];fine=target(W,H);broad=target((W+divisor-1)//divisor,(H+divisor-1)//divisor)
vao=U();fn(g,'glGenVertexArrays',None,I,C.POINTER(U))(1,C.byref(vao));fn(g,'glBindVertexArray',None,U)(vao)
buffer=U();fn(g,'glGenBuffers',None,I,C.POINTER(U))(1,C.byref(buffer));fn(g,'glBindBuffer',None,U,U)(0x8892,buffer)
bufferdata=fn(g,'glBufferData',None,U,C.c_ssize_t,P,U)
enableattr=fn(g,'glEnableVertexAttribArray',None,U);pointer=fn(g,'glVertexAttribPointer',None,U,I,U,C.c_ubyte,I,P);divisor=fn(g,'glVertexAttribDivisor',None,U,U)
offset=0
for i,n in enumerate([2,3,4,4,1]):
    enableattr(i);pointer(i,n,0x1406,0,56,P(offset*4));divisor(i,1);offset+=n
viewport=fn(g,'glViewport',None,I,I,I,I);draw=fn(g,'glDrawArrays',None,U,I,I)
instanced=fn(g,'glDrawArraysInstanced',None,U,I,I,I);read=fn(g,'glReadPixels',None,I,I,I,I,U,U,P);error=fn(g,'glGetError',U);finish=fn(g,'glFinish',None)
enable=fn(g,'glEnable',None,U);disable=fn(g,'glDisable',None,U);blend=fn(g,'glBlendFunc',None,U,U);clear=fn(g,'glClear',None,U)
fn(g,'glClearColor',None,F,F,F,F)(0,0,0,0)
active=fn(g,'glActiveTexture',None,U)
def render(count):
    use(sp);u2(loc(sp,b'view'),W,H);enable(0x0BE2);blend(1,1)
    for i,(fb,tex,w,h) in enumerate([fine,broad]):
        bindfb(0x8D40,fb);viewport(0,0,w,h);clear(0x4000);integer(sp,'broad',i)
        if count:instanced(5,0,4,count)
    disable(0x0BE2);bindfb(0x8D40,0);viewport(0,0,W,H);use(sc)
    for i,(fb,tex,w,h) in enumerate([fine,broad]):
        active(0x84C0+i);bind(0x0DE1,tex);integer(sc,['fine','diffuse'][i],i)
    scalar(sc,'exposure',1);draw(4,0,3)
    assert error()==0, 'GL error'
out=root/'optical-evidence';out.mkdir(exist_ok=True)
for case in data['cases']:
    arr=(F*len(case['instances']))(*case['instances']);bufferdata(0x8892,C.sizeof(arr),arr,0x88E8)
    render(case['count']);finish()
    samples=[]
    for _ in range(12):
        start=time.perf_counter();render(case['count']);finish();samples.append((time.perf_counter()-start)*1000)
    pixels=(C.c_ubyte*(W*H*4))();read(0,0,W,H,0x1908,0x1401,pixels);assert error()==0
    im=Image.frombytes('RGBA',(W,H),bytes(pixels)).transpose(Image.Transpose.FLIP_TOP_BOTTOM).convert('RGB')
    assert (im.getbbox() is None)==(case['name']=='inactive'),case['name']
    im.save(out/(str(W)+'x'+str(H)+'-'+case['name']+'.png'))
    samples.sort();print(case['name'], 'p50',round(samples[6],2),'p95',round(samples[-1],2),'ms',im.getextrema(),flush=True)
