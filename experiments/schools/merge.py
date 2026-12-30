"""The same school spelled in different ways in the SLSCA lists, joined into one entry (checked by hand, 28 Dec 2026).

Only where the spelling is the only difference, in the same town. MMV (Madya Maha Vidyalaya) and Central College are the
same words. A College, an MV and an MMV of one name are NOT joined: Gurukula College and Gurukula MMV in Kelaniya, for
example, are two schools and both play cricket. Every spelling stays searchable (last column of the row).
"""
# town: {the spelling to show: [the other spellings]}
MERGE = {
 "Beruwala": {"Al Humaisara NS": ["Al Hamaisara NS"]},
 "Maradana (Colombo 10)": {"Ananda College": ["Ananada College"]},
 "Akurana": {"Azhar MMV": ["Azahar MMV"]},
 "Gampaha": {"Bandaranayake College": ["Bandaranayaka College", "Bandaranayka College"]},
 "Veyangoda": {"Bandaranayake MMV": ["Bandaranayaka MMV"]},
 "Hunumulla": {"C.W.W.Kannangara Central College": ["C.W.W.Kannangara MMV"]},
 "Cinnamon Gardens (Colombo 7)": {"D.S.Senanayake College": ["D.S.Senanayaka College"], "Thurstan College": ["Thursatn College"]},
 "Kandana": {"De Mazenod College": ["De Mezenod College"], "St.Sebastian's College": ["St.Sebestian's College"]},
 "Slave Island (Colombo 2)": {"Defence Services College": ["Defense Services College"]},
 "Kurunegala": {"Defence Services College": ["Defense Service College"]},
 "Ambalangoda": {"Dharmasoka College": ["Dharmashoka College"]},
 "Havelock Town (Colombo 5)": {"Dudley Senanayaka College": ["Dudly Senanayaka College"]},
 "Tholangamuwa": {"Dudley Senanayaka College": ["Dudley Senanyaka College", "Dudly Senanayaka College"],
                  "Dudley Senanayake MMV": ["Dudley Senanayaka MMV"]},
 "Buttala": {"Dutugemunu MV": ["Dutugewmunu MV"]},
 "Ganemulla": {"Galahitiyawa Central College": ["Galahitiyawa MMV"]},
 "Nalladarankattuwa": {"Halambawatawana Sri Saddananda MV": ["Halambawatawan Sri Saddananda MV"]},
 "Point Pedro": {"Hartley College": ["Hardley College", "Hardly College"]},
 "Negombo": {"Harischandra College": ["Harischandara College", "Harishchandra College"]},
 "Piliyandala": {"Herman Gmeiner School": ["Herman Gminer School"]},
 "Jaffna": {"Jaffna Central": ["Jaffna MMV"]},
 "Polonnaruwa": {"Kaduruwela Nagara MV": ["Kaduruwewa Nagara MV", "Kanduruwela Nagara MV"]},
 "Kaikawala": {"Kaikawala MMV": ["Kaikawela MMV"]},
 "Ratmalana": {"Kandawala MV": ["Kandawela MV"]},
 "Ragama": {"Karunarathna Buddhist College": ["Karunarathne Buddist College"]},
 "Kurunduwatte": {"Kurunduwatte Royal College": ["Kurunduwatta Royal College"]},
 "Nawamedagama": {"Medagama Secondary School": ["Medagama Secondry School"]},
 "Kandy": {"Mahanama MV": ["Mahanama Maha Vidyalaya"]},
 "Malabe": {"Malabe Boys College": ["Malambe Boys College"]},
 "Dehiattakandiya": {"Medagama Secondary School": ["Medagama Secondry School"]},
 "Dodangoda": {"Miriswatta MV": ["Miriswatte MV"]},
 "Anuradhapura": {"Niwanthaka Chethiya MV": ["Niwanthachethiya MV"]},
 "Nuwara Eliya": {"Our Lady's Upper School": ["Our Ladies Upper School"]},
 "Polgahawela": {"Parakramabahu NS": ["Parackremabahu NS"], "St. Bernadette College": ["St.Bernadeth College"]},
 "Kelaniya": {"Pilapitiya President's College": ["Pilapitiya President College"], "Sri Dharmaloka MV": ["Si Dharmaloka MV"]},
 "Maharagama": {"President's College": ["Preseident's College", "President College"]},
 "Sri Jayawardenepura Kotte": {"President's College": ["President College", "President's College -C", "Presidents College"]},
 "Kadawatha": {"President's College": ["President College"]},
 "Ahungalla": {"Rajapaksha MV": ["Rajapakshe MV"]},
 "Bandarawela": {"S.Thomas' College": ["S.Thoama's College"]},
 "Gonapinuwala": {"Saralankara MV": ["Salalankara MV"]},
 "Sandalankawa": {"Sandalankawa MMV": ["Sandalanka MMV"]},
 "Padukka": {"Siri Piyarathana MMV": ["Sri Piyarathana MMV"]},
 "Mannar": {"Sittivinayakar Hindu College": ["Siththivinayagar Hindu College"]},
 "Asgiriya": {"Sri Chandananda Buddhist College": ["Sri Chandrananda Buddist College"]},
 "Ratnapura": {"St. Aloysius College": ["St.Aloysious College"]},
 "Kotahena (Colombo 13)": {"St. Benedict's College": ["St.Benadict College", "St.Benadicts College"]},
 "Wennappuwa": {"St. Joseph Vaz College": ["St. Joseph Vas College", "St. Joseph's Vaz College", "St.Joseph's Vas College"]},
 "Batticaloa": {"St. Michael's College": ["St.Michal's College"]},
 "Katuneriya": {"St. Sebastian's College": ["St.Sebestian's College"]},
 "Moratuwa": {"St. Sebastian's College": ["St.Sebestian's College"]},
 "Marawila": {"St.Xavier's College": ["St. Xavier College"]},
 "Galle": {"St.Aloysius College": ["St.Aloysious College"]},
 "Matara": {"St.Servatius College": ["St.Servatious College"]},
 "Kochchikade": {"Loyola College": ["Loyala College"]},
 "Teldeniya": {"Teldeniya National School": ["Theldeniya NS"]},
 "Maho": {"Vijayaba NS": ["Vijayabahu NS"]},
 "Matale": {"Vijayapala MV": ["Vijyapala MV"]},
 "Gampola": {"Wickramabahu NS": ["Wickremabahu NS", "Wikramabahu NS"]},
 "Giriulla": {"Wickramashila NS": ["Wickremashila NS"]},
}
# One school listed under two town names: (school, town whose place is kept, the other town, the town text to show).
SAME_PLACE = [("Marapola MV", "Marapola", "Veyangoda", "Marapola, Veyangoda")]   # Marapola is in Veyangoda (site owner)


def merge(rows):
    """rows: [name, town, district, lat, lon, "U13 U15"] -> the same with one row per school and a 7th column of other spellings."""
    order = lambda a: (int("".join(c for c in a if c.isdigit()) or 0), a)
    by = {(r[0], r[1]): list(r) for r in rows}
    def join(keep, others, show=None):
        have = [k for k in [keep] + others if k in by]
        if len(have) < 2: return
        got = [by.pop(k) for k in have]
        ages = sorted({a for r in got for a in r[5].split()}, key=order)
        also = sorted({x for k in have for x in ((k[0],) if k[0] != keep[0] else ())})
        by[(keep[0], show or keep[1])] = [keep[0], show or keep[1], *got[0][2:5], " ".join(ages)] + ([", ".join(also)] if also else [])
    for town, names in MERGE.items():
        for keep, others in names.items(): join((keep, town), [(o, town) for o in others])
    for name, town, other, show in SAME_PLACE: join((name, town), [(name, other)], show)
    return sorted(by.values(), key=lambda r: r[0].lower())
