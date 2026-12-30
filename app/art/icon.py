# Desenha o ícone: rua cheia de carros vista de cima. Gera os SVGs usados em art/render.mjs.
import math,os
D=os.path.dirname(os.path.abspath(__file__))
def car(x,y,c,dark,brake=True,rot=0):
    b='<rect x="-52" y="86" width="26" height="12" rx="5" fill="#ff3b30"/><rect x="26" y="86" width="26" height="12" rx="5" fill="#ff3b30"/>' if brake else ''
    return f'''<g transform="translate({x} {y}) rotate({rot})"><rect x="-64" y="-90" width="136" height="196" rx="40" fill="#000" opacity=".28"/>
<rect x="-66" y="-100" width="132" height="200" rx="42" fill="{c}"/><rect x="-66" y="-100" width="132" height="200" rx="42" fill="url(#sh)"/>
<path d="M-48 -44 Q0 -70 48 -44 L42 -8 Q0 -20 -42 -8Z" fill="#17324d"/><path d="M-42 44 Q0 54 42 44 L46 70 Q0 82 -46 70Z" fill="#17324d"/>
<rect x="-44" y="-10" width="88" height="56" rx="16" fill="{dark}"/><rect x="-50" y="-98" width="26" height="12" rx="6" fill="#fff6c8"/><rect x="24" y="-98" width="26" height="12" rx="6" fill="#fff6c8"/>{b}</g>'''
defs='<defs><linearGradient id="sh" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fd06a"/><stop offset="1" stop-color="#4fa64a"/></linearGradient></defs>'
road='<rect width="1024" height="1024" fill="url(#g)"/><g transform="rotate(24 512 512)"><rect x="214" y="-300" width="596" height="1624" fill="#e9e4d6"/><rect x="244" y="-300" width="536" height="1624" fill="#46505e"/><path d="M512 -300V1324" stroke="#fff" stroke-width="16" stroke-dasharray="70 56" opacity=".9"/></g>'
cars='<g transform="rotate(24 512 512) translate(512 512) scale(1.22) translate(-512 -502)">'+car(402,300,'#2f7df6','#5b9bff')+car(402,532,'#ffcb2e','#ffde73')+car(402,764,'#f2f4f7','#ffffff')+car(622,240,'#8b5cf6','#a98bff')+car(622,472,'#ff5a36','#ff8a6b')+car(622,704,'#16b8a6','#56d8ca')+'</g>'
svg=lambda body,vb='0 0 1024 1024':f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}">{defs}{body}</svg>'
open(D+'/icon.svg','w').write(svg(road+cars))
# ícone adaptável: a arte ocupa 72 dos 108 pontos; o resto é sobra para os recortes
open(D+'/back.svg','w').write(svg(road,'-256 -256 1536 1536').replace('<rect width="1024" height="1024"','<rect x="-256" y="-256" width="1536" height="1536"').replace('y="-300"','y="-700"').replace('height="1624"','height="2424"').replace('M512 -300V1324','M512 -700V1724'))
open(D+'/front.svg','w').write(svg('<g transform="translate(512 512) scale(.8) translate(-512 -512)">'+cars+'</g>','-256 -256 1536 1536'))
