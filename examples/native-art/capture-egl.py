"""Optional Linux EGL/GLES3 shader verifier, no browser or hardware dependency.
Requires Mesa EGL/GLES, Python and Pillow. Captures directly from shader pixels.
Run from the repository root: python examples/native-art/capture-egl.py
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
W,H=640,360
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
gt=U();gen(1,C.byref(gt));bind(0x0DE1,gt)
for name,value in [(0x2801,0x2601),(0x2800,0x2601),(0x2802,0x812F),(0x2803,0x812F)]:param(0x0DE1,name,value)
vao=U();fn(g,'glGenVertexArrays',None,I,C.POINTER(U))(1,C.byref(vao));fn(g,'glBindVertexArray',None,U)(vao)
fn(g,'glViewport',None,I,I,I,I)(0,0,W,H);draw=fn(g,'glDrawArrays',None,U,I,I);read=fn(g,'glReadPixels',None,I,I,I,I,U,U,P);error=fn(g,'glGetError',U);finish=fn(g,'glFinish',None)
root=Path(__file__).resolve().parent; data=json.loads(subprocess.check_output(['node',str(root/'capture-data.mjs')]))
programs=[program(data['vertex'],f) for f in data['shaderSources']];study=program(data['vertexSource'],data['fragmentSource']);print('Linked',len(programs)+1,'programs')
out=root/'evidence';out.mkdir(exist_ok=True);sheet=Image.new('RGB',(960,((len(data['cases'])+2)//3)*206),(13,16,15));label=ImageDraw.Draw(sheet)
for i,case in enumerate(data['cases']):
    c=case['uniforms'];art=case['mode']=='art';p=programs[case['index']] if art else study;use(p)
    image(0x0DE1,0,0x8058,128,1,0,0x1908,0x1401,(C.c_ubyte*len(c['pitch']))(*c['pitch']))
    def v(a,b,n,val):values(p,a if art else b,n,val)
    def f(a,b,val):scalar(p,a if art else b,val)
    u2(loc(p,b'res' if art else b'uResolution'),W,H); v('region','uRegion',4,[0,0,16/9,1]);v('levels','uLevels',4,c['levels']);v('hits[0]','uHits[0]',4,c['hits']);v('weights[0]','uWeights[0]',1,c['weights']);v('chroma[0]','uChroma[0]',1,c['chroma']);v('pigment[0]','uPigment[0]',3,c['p']);v('destination[0]','uDestination[0]',3,c['dest'])
    f('phase','uPhase',c['phase']);f('tension','uTension',c['tension']);f('gain','uGain',c['gain']);f('brightness','uBrightness',.9);f('evolution','uEvolution',c['arc'][0]);integer(p,'pitch' if art else 'uPitch',0)
    if art:values(p,'arc',4,c['arc']);scalar(p,'detail',1)
    else:values(p,'uPlucks[0]',4,c['plucks']);integer(p,'uLook',case['index'])
    draw(4,0,3);finish();tick=time.perf_counter();draw(4,0,3);finish();ms=(time.perf_counter()-tick)*1000
    buf=(C.c_ubyte*(W*H*4))();read(0,0,W,H,0x1908,0x1401,buf);assert error()==0,case['id']
    im=Image.frombytes('RGBA',(W,H),bytes(buf)).transpose(Image.Transpose.FLIP_TOP_BOTTOM).convert('RGB')
    assert (im.getbbox() is None)==(case['id']=='rest'),case['id']
    if case['id'] in ['tide','filigree','engine','estuary','confluence']:im.save(out/(case['id']+'.png'))
    x=(i%3)*320;y=(i//3)*206;sheet.paste(im.resize((320,180)),(x,y));label.text((x+8,y+184),case['name'],fill=(230,225,211));print(case['id'],round(ms,2),'ms',im.getextrema())
sheet.save(out/'repertoire.jpg',quality=91);print('Rendered',len(data['cases']),'cases, silence all zero.')
