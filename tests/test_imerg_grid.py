"""Offline checks of the IMERG grid reader (no network)."""
import numpy as np

from lankaweather import imerg_grid as g


def _ascii(var, nlon, nlat, val=0.2):
    lines = [f"{var}.lat, " + ", ".join(str(5.55 + 0.1 * j) for j in range(nlat))]
    for i in range(nlon):
        lines.append(f"{var}.{var}[{var}.time=1][{var}.lon={79.55 + 0.1 * i:.2f}], "
                     + ", ".join([str(val)] * (nlat - 1) + ["-9999.9"]))
    return "\n".join(lines)


def test_parse_shape_and_fill():
    a = g.parse_ascii(_ascii("precipitation", g.NLON, g.NLAT))
    assert a.shape == (g.NLON, g.NLAT)
    assert np.isnan(a[0, -1]) and a[0, 0] == 0.2


def test_parse_group_name_and_rejects_wrong_axis_order():
    assert g.parse_ascii(_ascii("Grid_precipitation", g.NLON, g.NLAT)) is not None
    assert g.parse_ascii(_ascii("precipitation", g.NLAT, g.NLON)) is None   # lat/lon swapped: refused


def test_u16_round_trip():
    a = np.array([[0.0, 12.34, np.nan, 7000.0]])
    b = g.from_u16(g.to_u16(a))
    assert b[0, 1] == 12.3 and np.isnan(b[0, 2]) and b[0, 3] == 6553.4


def test_save_load(tmp_path, monkeypatch):
    from datetime import date
    monkeypatch.setattr(g, "DIR", tmp_path)
    z = np.zeros((g.NLON, g.NLAT), np.uint16)
    g.save_month(2018, 1, {date(2018, 1, 2): (z, z + 5, 21), date(2018, 1, 1): (z + 1, z, 20)})
    m = g.load_month(2018, 1)
    assert sorted(m) == [date(2018, 1, 1), date(2018, 1, 2)] and m[date(2018, 1, 1)][2] == 20
