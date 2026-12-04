# The Weather Lab on the Internet Computer

Two canisters (programs) on the Internet Computer (ICP):

- **website**: the site itself, the same files as GitHub Pages. Every response is certified by the network,
  so nobody between the network and the reader can swap the content. Address: `https://<website-id>.icp.net`.
- **record**: the forecast record. Each evening's forecast for the next day (every district's chance of rain,
  heavy rain, 10 mm+ and 25 mm+) is added before that day starts. Its code ([src/record/main.mo](src/record/main.mo))
  allows one entry per day, only before 00:00 Sri Lanka time and at most 36 hours ahead, never changes or deletes an
  entry, and stamps each entry with the Internet Computer's own consensus time. Once the record's controllers are
  removed, nobody can change that code either.

## Who can do what

| Key | Can | Can't |
|---|---|---|
| **owner** (kept by the site owner, never on GitHub) | Update the website's code and settings; choose the record's writer key, until the record is locked | Change or delete a record entry (no method does that) |
| **ci** (GitHub secret `IC_CI_PEM`) | Upload website files; add tonight's record entry | Change the website's code, delete it or take its cycles; change or delete a record entry; write late |
| **anyone** | Read everything; top up either canister with cycles | Anything else |

If the GitHub account were taken over, the worst it could do is upload different website files (the owner
restores them with one sync) or add a forecast for a day that hasn't started. It can't touch past forecasts.

## Check a forecast yourself

1. Download the record entry, for example `https://<record-id>.raw.icp.net/2026-12-05`: the district chances
   and the time it was recorded (`recordedAtNanos`, nanoseconds since 1970 UTC).
2. For a check that goes through consensus (no single machine can fake the answer), install the `icp` tool
   (`npm install -g @icp-sdk/icp-cli`) and run
   `icp canister call <record-id> getConfirmed '("2026-12-05")' -n ic`.
3. Compare with the forecast on the site and in [predictions/ledger.csv](../predictions/ledger.csv) (rows for
   that `target_date` with `issue_slot` = `evening`). [forecast_record.py](forecast_record.py) is exactly how an
   entry is made from the ledger.
4. Check the record's code: `icp canister status <record-id> -n ic` shows its controllers (none once locked)
   and its module hash; build [src/record](src/record) yourself and compare the hash.

## Setting it up (owner, once)

You need Node.js 22 or newer, the repository, and some ICP. About 2T cycles (about 2.7 USD; 1T cycles = 1 XDR)
covers creating both canisters with 1T each, which lasts years at this size.

```bash
npm install -g @icp-sdk/icp-cli @icp-sdk/ic-wasm ic-mops
git clone https://github.com/X-355/lanka-weather && cd lanka-weather/ic

# 1. Your owner key. icp prints a seed phrase: write it on paper and keep it offline. Anyone with it controls the site.
icp identity new owner
icp identity default owner
icp identity principal            # your owner principal (public, safe to share)
icp identity account-id           # send your ICP here (from your exchange or wallet)

# 2. Turn ICP into cycles, then check
icp token balance -n ic
icp cycles mint --icp 1.5 -n ic   # or: icp cycles mint --cycles 2.2T -n ic
icp cycles balance -n ic

# 3. Create both canisters and upload the site (1T cycles each)
icp deploy -e ic --cycles 1t

# 4. The CI key for GitHub: it may upload website files and add record entries, nothing else
icp identity new ci --storage plaintext
CI=$(icp identity principal --identity ci)
icp canister call website authorize "(principal \"$CI\")" -e ic
icp canister call record setWriter "(principal \"$CI\")" -e ic
icp identity export ci > ci.pem   # paste its contents into GitHub: Settings → Secrets → Actions → New secret
                                  # named IC_CI_PEM. Then delete ci.pem.

# 5. Commit the canister IDs (public) so the workflows know where to deploy
git add .icp/data/mappings/ic.ids.json && git commit -m "ICP canister IDs" && git push
```

After that, every evening's forecast is recorded automatically (daily workflow) and every site update is uploaded
(Pages workflow). GitHub Pages keeps running as a backup copy.

### Lock the record (after a few nights of successful entries)

```bash
icp canister settings update record -e ic --remove-all-controllers
```

From then on nobody, including the owner, can change the record's code or its writer. Keep it topped up:
`icp canister top-up record --amount 1t -e ic` works for anyone. With no cycles a canister stops and, after its
freezing period, is deleted, so check its balance now and then (`icp canister status record -e ic`).

## Testing

`.github/workflows/ic.yml` (step `test`) deploys both canisters to a local ICP network and checks every rule of the
record (writer only, one entry per day, no late or early entries, no replacement) and that a CI key can upload
website files but not install code.
