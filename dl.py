import os, sys, urllib.request
ep = sys.argv[1]
src = os.path.join(ep, 'src'); os.makedirs(src, exist_ok=True)
P = {
 'p1_neewer': {'img': ['S984fd21e69504417b9b9313e7cfafb43M.jpg','Sdbfc8b48449d4fcf848bee8fc9d1bbffi.jpg','S3a22f43645a64c7cb1088be532c4eecdS.jpg','Sec171ab735bf4785b122efd602e7c759u.jpg','Sb2ef93ee8fb24d18b16e176f736c1e2aS.jpg','S24f803e4fc3f46f1a11e65df13e51616z.jpg','S0537c8563c354e779116c72f20dcfc96k.jpg','Sc995d78b3d664b64ac08ce62496af59fN.jpg'],
   'vid': 'https://video.aliexpress-media.com/play/u/ae_sg_item/3171099189/p/1/e/6/t/10301/5000490932763.mp4'},
 'p2_lymax': {'img': ['Sdd96fe577d004c0d9c6fa23469f0192fm.jpg','Sb30ccca9ee2949e290879620f9543860c.jpg','Sc319e3f042364bb2b6a12571cf61e449r.jpg','S41c6bc1567434f328d2f0f8f7e181a077.jpg','S5ea57a03283a487596f4fa134c4dff1a8.jpg','Sb370044000fc41abae080c121a3c3988j.jpg','S8a6ac7235bd842da981a3d5c99a3961ez.jpg','Sbb7c72d0d91240179a55b6a895d50973F.jpg','Sb3efe76831e646b59e774fd29982b058c.jpg','S1ca43ab609244b73a12fab9cee9d18bbu.jpg','Se39ef01d797d4bc38d9bdb15d9e5b721F.jpg','S21c6c29891b6494794faad1b4e403834G.jpg'],
   'vid': 'https://video.aliexpress-media.com/play/u/ae_sg_item/3000911042243/p/1/e/6/t/10301/5000275762347.mp4'},
 'p3_yeelight': {'img': ['S02d2b8fe26304911903e312caf967479I.jpg','S6a1e1d191d184ed38c032bb28d6c3b56f.jpg','Sbb30c41f64324a90b2a8c5eb099e64f1g.jpg','Sab9833473eb8453b8261e3ded15cd11cJ.jpg','Se3481386c96d4a0fb6006456eddd34c8C.jpg','Scdd41592b43744cea9455fa22df4c282d.jpg','S77f0386e8a65484fbb58c7c5fd79ab03W.jpg'],
   'vid': 'https://video.aliexpress-media.com/play/u/ae_sg_item/3000004200160/p/1/e/6/t/10301/5000249004815.mp4'},
 'p4_mijia': {'img': ['S51650c62de814c4ca08fa5d90bab0df8W.jpg','S8370d34effb54626a20cbe6770bb191ai.jpg','S99b70a3661174fa6823abbf1308055e3P.jpg','Sc1f05a9f887343b7a8a8d7f415b218d86.jpg','See04083bfbf54e868a4589f7b42b8872Q.jpg','S278f193d37f34b118094feb8a0302af5M.jpg','S2c5be9f0d7e74b3d88b87335cdaaa1cfz.jpg','Saf19384d65eb4a0596e832de99b0f3f9V.jpg','S1b323675e1534acf839ab7accf7f4e38h.jpg','S167dd5bcf85e4cdca4908edd7460602fU.jpg','Sf72c247ebe5a4882bc907620344942659.jpg','S4b41adeb60e9455c9ceff8eeb7c1846aq.jpg','S7a12f9c1ee2f403785bdd029def6822ei.jpg','Scdc635bf694a41ed9ac8b2fa4968fa630.jpg'],
   'vid': 'https://video.aliexpress-media.com/play/u/ae_sg_item/3000004200160/p/1/e/6/t/10301/5000642482701.mp4'},
}
H = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36', 'Referer': 'https://ko.aliexpress.com/'}
def get(u, p):
    if os.path.exists(p) and os.path.getsize(p) > 1000: return 'skip'
    r = urllib.request.urlopen(urllib.request.Request(u, headers=H), timeout=60).read()
    open(p, 'wb').write(r); return len(r)
for k, v in P.items():
    for i, f in enumerate(v['img']):
        try: print(k, i, get('https://ae-pic-a1.aliexpress-media.com/kf/' + f, os.path.join(src, f'{k}_i{i:02d}.jpg')))
        except Exception as e: print(k, i, 'ERR', e)
    try: print(k, 'vid', get(v['vid'], os.path.join(src, f'{k}_v.mp4')))
    except Exception as e: print(k, 'vid ERR', e)
