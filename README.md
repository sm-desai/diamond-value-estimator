# Diamond value estimator

A prototype that estimates what a natural diamond might sell for by comparing it with past sales. It shows a low, likely and high price, what moves the price, and the closest sales.

**The page says so when its sales are invented.** Invented sales only show how the tool works. Import at least 15 real sales to replace them in your own browser.

## Use it
Open `docs/index.html` in a browser. It is one file, works offline and needs no account.

To import sales, use a CSV with these columns: `sale_date`, `sold_price_usd`, `carat`, `shape`, `color`, `clarity`. You can also add `lab`, `report_number`, `source`, `url`, `status` and `origin`. Only import data you have the right to use.

## Limits
- Estimates only. This is not an appraisal, and not financial, insurance or legal advice.
- It covers natural, untreated, white diamonds. It does not price cut quality or fluorescence.
- It is not affiliated with GIA or any other grading lab, auction house or price list. Their names belong to their owners.

## More
[Privacy](PRIVACY.md) · [Security](SECURITY.md) · [License](LICENSE): all rights reserved

## Update the sales (owner only)
Sales live in `my-sales.csv`, in the folder that contains this one, so the full list is never part of this repository. Run `./publish.sh` to update both versions. Only rows with `yes` in the `public` column are copied here, and only their date, price, carat, shape, color, clarity and lab. With fewer than 15 public sales, none are copied and the page keeps its invented sample.

## Change it
Edit the files in `src`, then run `python3 tools/build.py`. Never edit `docs/index.html` by hand: its security policy only allows the exact code that was built.
