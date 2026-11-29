#!/usr/bin/env python3
"""Synthesize the soundtrack with ffmpeg's aevalsrc (no samples, no copyrighted audio)."""
import subprocess

DUR = 72
terms = []

# ambient pad (slow beating drone)
terms.append("0.16*sin(2*PI*55*t)")
terms.append("0.09*sin(2*PI*82.5*t+1.5*sin(2*PI*0.08*t))")
terms.append("0.06*sin(2*PI*110.6*t)")
terms.append("0.045*sin(2*PI*164.8*t)*(0.5+0.5*sin(2*PI*0.07*t))")
terms.append("0.03*sin(2*PI*220.3*t)*(0.5+0.5*sin(2*PI*0.05*t+1))")

# QR playback ticks: 10 per second while the sender plays (22s..58.8s)
terms.append("if(between(t,22,58.8),0.30*sin(2*PI*2300*t)*exp(-mod(t,0.1)*140),0)")
# softer hat underneath, offset
terms.append("if(between(t,22,58.8),0.10*sin(2*PI*5200*t)*exp(-mod(t+0.05,0.1)*260),0)")

# chapter transitions: rising chirp + low hit
for T in (7.3, 18.3, 30.3, 42.3, 55.3, 65.3):
    terms.append(f"if(between(t,{T},{T+0.45}),0.22*sin(2*PI*(420+1500*(t-{T})/0.45)*t)*exp(-(t-{T})*6),0)")
    terms.append(f"if(gte(t,{T}),0.35*sin(2*PI*58*(t-{T}))*exp(-(t-{T})*5),0)")

# packing impact + slicing sweep
terms.append("if(gte(t,10.8),0.45*sin(2*PI*52*(t-10.8))*exp(-(t-10.8)*4),0)")
terms.append("if(between(t,10.8,12.3),0.16*sin(2*PI*(380+1800*(t-10.8))*t)*(1-(t-10.8)/1.5),0)")

# camera REC beep when recording starts
terms.append("if(between(t,30.9,31.05),0.18*sin(2*PI*1500*t),0)")

# decode: rejected frames (low buzz) at the gate crossings
for T in (45.7, 48.8, 51.8, 54.9):
    terms.append(f"if(between(t,{T},{T+0.28}),0.20*sin(2*PI*140*t)*sgn(sin(2*PI*35*t))*exp(-(t-{T})*5),0)")

# success arpeggio
for i, (f, T) in enumerate(((659.3, 59.6), (880.0, 59.82), (1318.5, 60.04), (1760.0, 60.26))):
    terms.append(f"if(gte(t,{T}),0.14*sin(2*PI*{f}*(t-{T}))*exp(-(t-{T})*2.6),0)")

# closing bullets: three soft pings
for T in (66.0, 67.5, 69.0):
    terms.append(f"if(gte(t,{T}),0.12*sin(2*PI*988*(t-{T}))*exp(-(t-{T})*3.2),0)")

expr = "+".join(terms)
af = "aecho=0.8:0.6:70|140:0.35|0.2,lowpass=f=9000,volume=0.9,afade=t=in:st=0:d=1.5,afade=t=out:st=69:d=3,alimiter=limit=0.95"
subprocess.run([
    "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
    "-f", "lavfi", "-i", f"aevalsrc=exprs='{expr}':s=44100:d={DUR}",
    "-af", af, "-ac", "2", "-c:a", "aac", "-b:a", "192k", "audio.m4a",
], check=True)
print("wrote audio.m4a")
