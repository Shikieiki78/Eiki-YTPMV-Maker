"""Style-neutral cubic Bezier easing, with robust time-axis inversion."""
import argparse
import json
import math
from pathlib import Path


def ordinate(u, a, b):
    v = 1.0 - u
    return 3.0*v*v*u*a + 3.0*v*u*u*b + u*u*u


def cubic_bezier(progress, points):
    if len(points) != 4:
        raise ValueError('Expected x1,y1,x2,y2')
    x1,y1,x2,y2 = map(float, points)
    p = float(progress)
    if not all(math.isfinite(v) for v in (p,x1,y1,x2,y2)):
        raise ValueError('Time and control points must be finite')
    if not (0 <= x1 <= 1 and 0 <= x2 <= 1):
        raise ValueError('Time control coordinates must lie in [0,1]')
    if p <= 0:
        return 0.0
    if p >= 1:
        return 1.0
    lo,hi = 0.0,1.0
    # Fixed-iteration bisection works with vertical tangents and zero dx/du.
    # Do not stop at a loose X tolerance: near singular slopes it distorts Y.
    for _ in range(64):
        mid = (lo+hi)*0.5
        if mid == lo or mid == hi:
            break
        x = ordinate(mid,x1,x2)
        if x == p:
            return ordinate(mid,y1,y2)
        if x < p:
            lo = mid
        else:
            hi = mid
    return ordinate((lo+hi)*0.5,y1,y2)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--pack',type=Path,required=True)
    parser.add_argument('--curve',required=True)
    parser.add_argument('--time',type=float,nargs='+',required=True)
    args = parser.parse_args()
    data = json.loads((args.pack/'curves.json').read_text(encoding='utf-8-sig'))
    matches = [c for c in data['curves'] if c['id']==args.curve]
    if len(matches) != 1:
        parser.error('Curve id must resolve to exactly one entry')
    points = matches[0]['control_points']
    result = [{'time':t,'progress':cubic_bezier(t,points)} for t in args.time]
    print(json.dumps(result,ensure_ascii=False,indent=2))


if __name__ == '__main__':
    main()