#!/usr/bin/env python3
"""Kursdaten für das Markt-Briefing von Ranca Strategix.

Holt von Yahoo Finance Tages-, 1-Stunden- und 5-Minuten-Kerzen für DAX, Nasdaq-100-Future und Gold-Future
und schreibt sie gekürzt als JSON (Feld "market" im Briefing). Trend, Level, Value Area und Setups
rechnet die App selbst aus (logic.js).

Aufruf:  python3 market_snapshot.py > market.json
Test:    python3 market_snapshot.py --from-dir <ordner mit NQF_1d.json ...>
"""
import json, sys, os, urllib.request, datetime as dt
from zoneinfo import ZoneInfo

BERLIN = ZoneInfo('Europe/Berlin')
# key, Yahoo-Symbol, Session für das Profil in Berliner Zeit (Start, Ende)
INSTRUMENTS = [
    ('dax', '^GDAXI', ('09:00', '17:30')),
    ('nasdaq', 'NQ=F', ('15:30', '22:00')),
    ('gold', 'GC=F', ('14:20', '19:30')),
]
RANGES = {'1d': '6mo', '1h': '1mo', '5m': '5d'}


def fetch(symbol, interval, from_dir=None):
    if from_dir:
        name = symbol.replace('=', '').replace('^', '') + '_' + interval + '.json'
        with open(os.path.join(from_dir, name)) as f:
            return json.load(f)
    url = f'https://query1.finance.yahoo.com/v8/finance/chart/{symbol}?interval={interval}&range={RANGES[interval]}'
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def bars(data, with_volume=False):
    res = data['chart']['result'][0]
    q = res['indicators']['quote'][0]
    out = []
    for i, t in enumerate(res.get('timestamp') or []):
        o, h, l, c = q['open'][i], q['high'][i], q['low'][i], q['close'][i]
        if None in (o, h, l, c):
            continue
        row = [t, round(o, 2), round(h, 2), round(l, 2), round(c, 2)]
        if with_volume:
            row.append(int(q['volume'][i] or 0))
        out.append(row)
    return out


def last_session(m5, start, end, now):
    """5-Minuten-Kerzen der letzten abgeschlossenen Session (Berliner Zeit)."""
    by_day = {}
    for b in m5:
        t = dt.datetime.fromtimestamp(b[0], BERLIN)
        hm = t.strftime('%H:%M')
        if start <= hm < end:
            by_day.setdefault(t.strftime('%Y-%m-%d'), []).append(b)
    today, hm_now = now.strftime('%Y-%m-%d'), now.strftime('%H:%M')
    days = sorted(d for d in by_day if d < today or (d == today and hm_now >= end))
    return (days[-1], by_day[days[-1]]) if days else (None, [])


def main():
    from_dir = sys.argv[2] if len(sys.argv) > 2 and sys.argv[1] == '--from-dir' else None
    now = dt.datetime.now(BERLIN)
    out = {'fetchedAt': now.isoformat(timespec='minutes'), 'source': 'Yahoo Finance', 'instruments': {}}
    for key, sym, (start, end) in INSTRUMENTS:
        try:
            d = bars(fetch(sym, '1d', from_dir))[-80:]
            h1 = bars(fetch(sym, '1h', from_dir))[-160:]
            day, sess = last_session(bars(fetch(sym, '5m', from_dir), with_volume=True), start, end, now)
            out['instruments'][key] = {'symbol': sym, 'd': d, 'h1': h1, 'session': {'date': day, 'from': start, 'to': end, 'm5': [[b[0], b[2], b[3], b[4], b[5]] for b in sess]}}
        except Exception as e:  # ein Instrument darf fehlen, die anderen bleiben
            out['instruments'][key] = {'symbol': sym, 'error': str(e)[:200]}
    json.dump(out, sys.stdout, separators=(',', ':'))


if __name__ == '__main__':
    main()
