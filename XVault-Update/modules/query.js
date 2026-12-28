// Pure functions shared with the search worker. Quoted terms are literal, terms combine with AND.
function compileVaultQuery(query) {
  const tokens = query.match(/(?:[^\s"]+|"[^"]*"?)+/gu) || [];
  const rules = tokens.map(token => {
    const negated = token.startsWith('-') && token.length > 1;
    if (negated) token = token.slice(1);
    const field = /^(from|since|until|has|is|tag):(.+)$/iu.exec(token);
    const value = (field ? field[2] : token).replaceAll('"','').trim().toLowerCase();
    const key = field?.[1].toLowerCase();
    let matches;
    if (key === 'from') {
      const handle = value.replace(/^@/, '');
      matches = p => !!handle && (p.username || '').toLowerCase().replace(/^@/,'') === handle;
    } else if (key === 'since' || key === 'until') {
      const time = new Date(value + 'T00:00:00');
      const valid = /^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(+time)
        && time.getDate() === Number(value.slice(-2));
      if (!valid) return () => false;
      const stamp = +time;
      matches = key === 'since' ? p => p.lastCapturedAt >= stamp : p => p.lastCapturedAt < stamp;
    } else if (key === 'tag') {
      matches = p => p.favorite && p.favoriteTags?.some(t => t.name.toLowerCase() === value);
    } else if (key === 'has') {
      matches = ({__proto__:null, image:p=>p.hasImage, video:p=>p.hasVideo, media:p=>p.hasImage || p.hasVideo,
        note:p=>p.note?.trim(), text:p=>p.text?.trim()})[value];
    } else if (key === 'is') {
      matches = ({__proto__:null, favorite:p=>p.favorite, pinned:p=>p.pinned, opened:p=>p.clicked, viewed:p=>p.qualifiedAt,
        unread:p=>!p.clicked && !p.qualifiedAt && !p.manualRead, untagged:p=>p.favorite && !p.favoriteTags?.length,
        flash:p=>p.flashLost && !p.clicked})[value];
    } else {
      matches = p => [p.displayName,p.username,p.text,p.note].some(text => (text || '').toLowerCase().includes(value));
    }
    if (typeof matches !== 'function') return () => false;
    return negated ? p => !matches(p) : matches;
  });
  return post => rules.every(rule => rule(post));
}
