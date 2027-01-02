/** Fixed-size recent timing sample window; cumulative count, bounded memory. */
export class TimingWindow {
  private readonly values=new Float64Array(4096);
  private count=0;
  add(ms:number){if(Number.isFinite(ms)&&ms>=0){this.values[this.count%this.values.length]=ms;this.count++;}}
  summary(){
    const n=Math.min(this.count,this.values.length);if(!n)return {count:0};
    const a=this.values.slice(0,n).sort(),q=(p:number)=>Number(a[Math.floor((n-1)*p)]!.toFixed(3));
    return {count:this.count,window:n,p50:q(.5),p95:q(.95),p99:q(.99),max:q(1)};
  }
}
