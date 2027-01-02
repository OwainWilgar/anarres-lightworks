/** Bounded rolling sample window. Counts remain cumulative; percentiles cover
 * only the most recent window, not an unbounded session history. */
export class SampleWindow {
  constructor(capacity=4096){this.data=new Float64Array(capacity);this.count=0;}
  add(value){if(Number.isFinite(value)&&value>=0){this.data[this.count%this.data.length]=value;this.count++;}}
  summary(){
    const n=Math.min(this.count,this.data.length);
    if(!n)return {count:0};
    const a=this.data.slice(0,n).sort(),q=p=>+a[Math.floor((n-1)*p)].toFixed(3);
    return {count:this.count,window:n,p50:q(.5),p95:q(.95),p99:q(.99),max:q(1)};
  }
}
