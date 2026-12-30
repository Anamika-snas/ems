import sys; sys.argv=['x']; from comp import *
out=[]
for k in ('petals','leaves'):
    d=np.load(f'r/{k}.npz')['rgba'].astype(np.float32); a=np.clip(d[...,3:],0,1); c=enc(np.clip(np.where(a>1e-3,d[...,:3]/np.maximum(a,1e-3),0)*(1.02 if k=='petals' else 1.25),0,1)); np.save(f'r/{k}_rgba.npy', np.concatenate([c,a],-1).astype(np.float32))
    out.append(c*a+(1-a)*np.array([.75,.8,.85])); print(k, [round(float(max(a[0,i*256:(i+1)*256].max(),a[-1,i*256:(i+1)*256].max(),a[:,i*256:i*256+4].max(),a[:,(i+1)*256-4:(i+1)*256].max())),2) for i in range(4)])
save('r/z.jpg', np.concatenate(out,0))
