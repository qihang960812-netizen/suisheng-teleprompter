/* A cursor is always a count of spoken characters. Punctuation has no duration. */
export const CueText = (() => {
  const aliases = {};
  for (const group of ['的得地','他她它','在再','做作','哪那','里裏裡','台臺','个個','说說','这這','为為','与與','读讀','声聲','时時','来來','开開','听聽','着著','吗嗎','过過','还還','点點','话話','会會','后後','风風','们們','从從','见見','样樣','一壹1','二贰两兩2','三叁3','四肆4','五伍5','六陆6','七柒7','八捌8','九玖9','零〇0']) {
    for (const x of group) aliases[x] = group[0];
  }
  function norm(str) {
    let clean = '';
    for (const c of str.normalize('NFKC').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()) {
      if (/[\p{Letter}\p{Number}]/u.test(c)) clean += aliases[c] || c;
    }
    return clean;
  }
  // Align the latest part of the transcript. Penalties for distance and short
  // matches prevent repeated openings or isolated filler words from skipping lines.
  function advance(script, cursor, spoken) {
    if (!spoken || cursor >= script.length) return cursor;
    const tail = spoken.slice(-40);
    if (tail.length < 4 && /^[a-z]+$/.test(tail) && script.length-cursor>tail.length) return cursor;
    const left = Math.max(0, cursor - 44), end = Math.min(script.length, cursor + 135);
    const width = end - left + 1;
    let prev = new Int16Array(width), hits = new Uint8Array(width), span = new Uint8Array(width);
    let best = -1, pos = cursor;
    for (let i = 1; i <= tail.length; i++) {
      const next = new Int16Array(width), matched = new Uint8Array(width), lengths = new Uint8Array(width);
      for (let j = 1; j < width; j++) {
        const same = tail[i-1] === script[left+j-1];
        const diagonal = prev[j-1] + (same ? 5 : -3);
        const insert = prev[j]-3, drop = next[j-1]-3;
        const score = Math.max(0,diagonal,insert,drop);
        if (!score) continue;
        next[j] = score;
        if (score === diagonal) {
          matched[j] = hits[j-1] + Number(same);
          lengths[j] = span[j-1]+1;
        } else if (score === insert) {
          matched[j] = hits[j];
          lengths[j] = span[j]+1;
        } else {
          matched[j] = matched[j-1];
          lengths[j] = lengths[j-1]+1;
        }
        if (i !== tail.length || !same || score !== diagonal) continue;
        const to = left+j, gap = to-cursor, count = matched[j];
        const skip = Math.max(0, gap - count);
        const minimum = skip > 38 ? 6 : skip > 14 ? 5 : skip > 4 ? 4 : skip > 0 ? 3 : 1;
        if (count < minimum || count < lengths[j] * .59) continue;
        const value = score - skip * .13 - Math.abs(gap) * .15 + (gap === 1 ? .65 : gap === 0 ? .4 : 0);
        if (value > best) { best = value; pos = to; }
      }
      prev = next; hits = matched; span = lengths;
    }
    return Math.max(cursor,pos);
  }
  // Preserve explicit line breaks and prefer natural breath/word breaks. A
  // screen row is always measured with the same font used for the prompt.
  const close = /[，。；：？！、,.!?:;”’）》】」』…%％]/u;
  const open = /[“‘（《【「『]/u;
  const latin = /[a-z0-9]/i;
  const words = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh-CN',{granularity:'word'}) : null;
  function wrapRows(source,maxWidth,measure) {
    const rows=[];
    let offset=0;
    for(const paragraph of source.split(/\r\n?|\n/)) {
      const content=paragraph.trim().replace(/\s+/g,' ');
      if (!content) continue;
      const chars=Array.from(content);
      const boundaries=new Set();
      if (words && chars.length<16000) {
        let count=0;
        for(const {segment} of words.segment(content)) {
          count+=Array.from(segment).length;
          boundaries.add(count);
        }
      }
      for(let start=0;start<chars.length;) {
        if (chars[start]===' ') {start++;continue}
        let end=start, stop=0, word=0, safe=0;
        while(end<chars.length) {
          const width=measure(chars.slice(start,end+1).join(''));
          if (width>maxWidth && end>start) break;
          const ch=chars[end++], next=chars[end]||'';
          if (open.test(ch) || close.test(next)) continue;
          safe=end;
          if ((close.test(ch) || /[。！?？；!]/.test(ch)) && width>=maxWidth*.42 &&
              !(latin.test(chars[end-2]||'') && latin.test(next) && /[.,:]/.test(ch))) stop=end;
          if ((boundaries.has(end) || ch===' ' || next===' ') && width>=maxWidth*.60) word=end;
        }
        if (end<chars.length) {
          end=stop||word||safe||end;
          // Avoid leaving a single character stranded on the following row.
          if (chars.length-end===1 && end-start>3 && !close.test(chars[end-1]) && !close.test(chars[end-2])) end--;
        }
        const text=chars.slice(start,end).join('').trim(), n=norm(text).length;
        if (n) {
          rows.push({text,start:offset,end:offset+n});
          offset+=n;
        } else if (text && rows.length && measure(rows.at(-1).text+text)<=maxWidth) {
          rows.at(-1).text+=text;
        }
        start=end;
      }
    }
    return rows;
  }
  function indexAt(rows,pos) {
    let l=0,r=rows.length-1;
    while(l<r) {
      const m=(l+r)>>>1;
      if(rows[m].end<=pos) l=m+1;
      else r=m;
    }
    return l;
  }
  return {norm,advance,wrapRows,indexAt};
})();

export function normalize(text) {
  return Array.from(CueText.norm(text));
}
export function rowsFor(script,width=72,measure=s=>Array.from(s).length) {
  const units=script.replace(/([。！？!?；;])([”’）》】」』]*)/gu,'$1$2\n');
  return CueText.wrapRows(units,width,measure).map(row=>row.text);
}
export class ScriptMatch {
  constructor(rows) {
    this.script='';
    this.starts=[];
    this.rows=rows.map(row=>{
      const start=this.script.length;
      this.starts.push(start);
      this.script+=CueText.norm(row);
      return {text:row,start,end:this.script.length};
    });
  }
  position(transcript,cursor) {
    const to=CueText.advance(this.script,cursor,CueText.norm(transcript));
    return to>cursor?to:null;
  }
  lineAt(cursor) {return CueText.indexAt(this.rows,cursor)}
}
