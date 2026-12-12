export type ResourceCategory =
  | 'Position Sizing'
  | 'Forex Mechanics'
  | 'Multi-Asset Specs'
  | 'Risk Management'
  | 'Practical Tutorials';

export interface ArticleSection {
  heading: string;
  paragraphs: string[];
  formula?: string;
  bullets?: string[];
  table?: {
    headers: string[];
    rows: string[][];
  };
}

export interface EducationalArticle {
  slug: string;
  title: string;
  shortTitle: string;
  category: ResourceCategory;
  readingTime: string;
  lastReviewed: string;
  summary: string;
  metaDescription: string;
  keywords: string[];
  keyTakeaways: string[];
  sections: ArticleSection[];
  calculatorPresetLabel: string;
}

export const RESOURCE_CATEGORIES: readonly ResourceCategory[] = [
  'Position Sizing',
  'Forex Mechanics',
  'Multi-Asset Specs',
  'Risk Management',
  'Practical Tutorials',
] as const;

export const EDITORIAL_REVIEW_DATE = 'December 12, 2026';

export const EDUCATIONAL_ARTICLES: EducationalArticle[] = [
  {
    slug: 'position-sizing-fundamentals',
    title: 'Position Sizing Fundamentals: Protecting Capital Before Entry',
    shortTitle: 'Position Sizing Fundamentals',
    category: 'Position Sizing',
    readingTime: '6 min read',
    lastReviewed: EDITORIAL_REVIEW_DATE,
    summary:
      'Learn what position sizing means, how percentage-based risk controls drawdown across losing streaks, and how balance, stop-loss distance, and broker volume steps combine into exact lot volume.',
    metaDescription:
      'Master position sizing fundamentals: fixed-fractional percentage risk, account balance scaling, core sizing math, and strict downward volume rounding.',
    keywords: [
      'position sizing',
      'lot size formula',
      'percentage risk',
      'account balance',
      'capital preservation',
    ],
    keyTakeaways: [
      'Position size is the dependent output of your risk budget and stop-loss distance — never an arbitrary habit.',
      'Percentage-based risk scales volume automatically as account equity grows or contracts.',
      'Strict downward rounding to the broker volume step prevents realized risk from exceeding your planned limit.',
    ],
    sections: [
      {
        heading: 'What Position Sizing Means in Practice',
        paragraphs: [
          'Position sizing determines how many lots, ounces, contracts, or barrels you trade on a single setup so that if price hits your stop-loss, the financial loss remains inside a predefined limit.',
          'Many retail traders pick a familiar lot size—such as 0.10 or 1.00 lot—regardless of whether the stop-loss is 12 pips or 75 pips away. Doing so causes realized risk to swing wildly from trade to trade, turning a normal losing streak into severe drawdown.',
        ],
      },
      {
        heading: 'The Core Position Sizing Equation',
        paragraphs: [
          'Before selecting volume, you define two inputs from your risk plan and chart structure: your monetary Risk Budget in account currency, and your Stop-Loss Distance measured from entry to stop-loss.',
        ],
        formula:
          'Recommended Volume = floor_step( Risk Budget ÷ (SL Loss per Lot in Account Currency + Additive Costs per Lot) )',
        bullets: [
          'Risk Budget (Percentage Mode): Account Balance × (Risk % ÷ 100).',
          'Risk Budget (Fixed Mode): An explicit cash limit verified not to exceed your Account Balance.',
          'SL Loss per Lot: Price distance multiplied by contract size (or tick count × tick value), converted into your account currency.',
        ],
      },
      {
        heading: 'How Account Balance & Percentage Risk Work Together',
        paragraphs: [
          'Under fixed-fractional risk, risking a consistent 1% links trade size directly to current equity. Suppose two traders enter the same EUR/USD setup with a 20.0-pip stop-loss ($10.00 per pip per 100,000-unit standard lot = $200.00 risk per standard lot):',
        ],
        table: {
          headers: ['Account Balance', 'Risk %', 'Risk Budget', 'SL Risk / Lot', 'Position Size'],
          rows: [
            ['$5,000 USD', '1.00%', '$50.00', '$200.00', '0.25 standard lots'],
            ['$10,000 USD', '1.00%', '$100.00', '$200.00', '0.50 standard lots'],
            ['$25,000 USD', '1.00%', '$250.00', '$200.00', '1.25 standard lots'],
            ['$10,000 USD', '2.00%', '$200.00', '$200.00', '1.00 standard lot'],
          ],
        },
      },
      {
        heading: 'Why Strict Downward Rounding Matters',
        paragraphs: [
          'If your risk budget is $100.00 and a 27-pip stop-loss yields 0.37037 standard lots, rounding up to 0.38 lots would risk $102.60—silently breaching your limit. Pipstine floors downward to the nearest valid broker step (0.37 lots = $99.90 risk) so actual risk stays strictly at or below your budget.',
          'When even the broker minimum volume (such as 0.01 lots) exceeds your risk budget for a wide stop-loss, Pipstine flags the setup instead of guessing an oversized trade.',
        ],
      },
    ],
    calculatorPresetLabel: 'Open Position Size Calculator',
  },
  {
    slug: 'forex-pips-lots-contract-sizes',
    title: 'Forex Pips, Pip Values, Lots, and Contract Sizes Explained',
    shortTitle: 'Forex Pips, Lots & Contract Sizes',
    category: 'Forex Mechanics',
    readingTime: '7 min read',
    lastReviewed: EDITORIAL_REVIEW_DATE,
    summary:
      'Understand the difference between pips and fractional pipettes (ticks), how Standard, Mini, and Micro lots scale contract size, and why quote currency determines pip convention.',
    metaDescription:
      'Detailed guide to Forex pips, ticks, standard/mini/micro lot contract sizes, currency pair conventions, and exact pip value formulas.',
    keywords: [
      'forex pips',
      'pip value',
      'standard mini micro lot',
      'contract size',
      'jpy pip size',
    ],
    keyTakeaways: [
      'Most Forex pairs define 1 pip as 0.0001, while JPY and NGN quoted pairs define 1 pip as 0.01.',
      'Pipettes (ticks) are one-tenth of a pip: 0.00001 on 5-decimal pairs and 0.001 on 3-decimal JPY/NGN pairs.',
      'Pip value per lot equals Contract Size × Pip Size in the quote currency, then converted to your account currency.',
    ],
    sections: [
      {
        heading: 'Pips vs. Ticks (Fractional Pipettes)',
        paragraphs: [
          'A pip ("percentage in point") is the standardized unit used to measure price movement in foreign exchange. Modern brokers typically display an extra fifth decimal place (or third decimal place for JPY/NGN pairs) called a tick or pipette.',
        ],
        table: {
          headers: ['Pair Convention', 'Example Pair', '1 Pip Size', '1 Tick (Pipette)', 'Example Quote'],
          rows: [
            ['4/5-Decimal Majors & Crosses', 'EUR/USD, GBP/CAD', '0.0001', '0.00001', '1.08500'],
            ['2/3-Decimal Yen Crosses', 'USD/JPY, GBP/JPY', '0.01', '0.001', '150.250'],
            ['2/3-Decimal Naira Pairs', 'USD/NGN, EUR/NGN', '0.01', '0.001', '1485.250'],
          ],
        },
      },
      {
        heading: 'Standard, Mini, and Micro Lots',
        paragraphs: [
          'A Forex "lot" specifies the contract size—how many units of the base currency (the first currency in the pair) are represented by 1.00 traded lot. Many brokers let you trade fractional steps (0.01) of a 100,000-unit contract, while dedicated cent/mini/micro accounts define a smaller 1.00 lot size outright.',
        ],
        table: {
          headers: ['Lot Profile', 'Contract Size (1.00 Lot)', 'EUR/USD Pip Value (Quote = USD)', 'Min 0.01 Volume Units'],
          rows: [
            ['Standard Lot', '100,000 base units', '$10.00 per pip', '1,000 base units'],
            ['Mini Lot', '10,000 base units', '$1.00 per pip', '100 base units'],
            ['Micro Lot', '1,000 base units', '$0.10 per pip', '10 base units'],
          ],
        },
      },
      {
        heading: 'How Quote Currency Changes Pip Value',
        paragraphs: [
          'Pip value always arises first in the quote (second) currency of the pair, because profit and loss are settled per unit of quote currency:',
        ],
        formula: 'Pip Value per Lot (in Quote Currency) = Contract Size × Pip Size',
        bullets: [
          'EUR/USD (Standard): 100,000 × 0.0001 = $10.00 USD per pip.',
          'USD/JPY (Standard): 100,000 × 0.01 = 1,000 JPY per pip (around $6.67 USD when USD/JPY = 150.000).',
          'EUR/GBP (Standard): 100,000 × 0.0001 = £10.00 GBP per pip (converted to USD or EUR via live FX rate).',
          'USD/CAD (Standard): 100,000 × 0.0001 = CA$10.00 CAD per pip.',
        ],
      },
      {
        heading: 'Confirming Broker Contract Overrides',
        paragraphs: [
          'Inside Pipstine, Forex instruments include Standard (100,000), Mini (10,000), and Micro (1,000) profiles, plus an editable Contract Size field and Advanced Specification Overrides drawer so your broker’s exact contract multiplier, volume step, and minimum volume are always respected.',
        ],
      },
    ],
    calculatorPresetLabel: 'Calculate Forex Position Size',
  },
  {
    slug: 'currency-conversion-position-sizing',
    title: 'Currency Conversion in Position Sizing: Direct, Inverse, and Cross Rates',
    shortTitle: 'Universal Currency Conversion',
    category: 'Forex Mechanics',
    readingTime: '6 min read',
    lastReviewed: EDITORIAL_REVIEW_DATE,
    summary:
      'Why you can never assume an exchange rate equals 1, and how Pipstine resolves direct, inverse, entry-derived, and two-leg cross conversions across 9 account currencies.',
    metaDescription:
      'How currency conversion affects Forex, Metal, and Index position sizing across USD, EUR, GBP, JPY, NGN, CHF, CAD, AUD, and NZD accounts.',
    keywords: [
      'currency conversion',
      'cross currency conversion',
      'inverse exchange rate',
      'pip value account currency',
    ],
    keyTakeaways: [
      'Every non-1:1 calculation multiplies profit-currency risk by an explicit Profit → Account conversion rate.',
      'Assuming a fixed $10/pip value on USD/JPY, USD/CAD, or EUR/GBP produces severe sizing errors.',
      'Cross-funded accounts (such as NGN or CHF trading GBP/JPY) use two-leg conversion paths verified by timestamp.',
    ],
    sections: [
      {
        heading: 'Why 1:1 Assumptions Break Risk Management',
        paragraphs: [
          'Suppose your account is funded in USD and you trade GBP/JPY. A 1.00 standard lot moves 1,000 JPY per pip—not $10. Without dividing by the JPY/USD conversion rate, your calculator would misjudge risk by roughly 50%, leading to wildly oversized or undersized orders.',
          'The same distortion occurs when an account funded in EUR, GBP, CHF, or NGN trades USD-quoted Gold (XAU/USD) or DAX 40 (GER40, which settles in EUR).',
        ],
      },
      {
        heading: 'Pipstine’s Four-Tier Conversion Hierarchy',
        paragraphs: [
          'Pipstine resolves Profit Currency → Account Currency conversion using a strict deterministic hierarchy before allowing any calculation to complete:',
        ],
        bullets: [
          '1. Exact Identity (1:1): When Profit Currency matches Account Currency (for example, EUR/USD on a USD account, or GER40 on a EUR account), conversion factor = 1.',
          '2. Direct or Inverse Market Rate: Uses a live, delayed, or user-provided Profit → Account rate, or computes 1 ÷ (Account → Profit) in full decimal precision.',
          '3. Two-Leg Cross-Currency Path: Combines two validated currency legs via a bridge currency (such as JPY → USD followed by USD → NGN) and checks the oldest leg timestamp for staleness.',
          '4. Entry-Price Derivation (Quote → Base): When Profit Currency equals the instrument quote currency and Account Currency equals the base currency (e.g., USD account trading USD/JPY), Pipstine can derive Profit → Account directly as 1 ÷ Entry Price if no external rate is supplied.',
        ],
      },
      {
        heading: 'Checking Data Freshness & Unavailable Rates',
        paragraphs: [
          'Live market quotes reflect timestamps within 5 minutes, delayed intraday feeds cover 5–60 minutes (or up to 26 hours for daily ECB/reference feeds), and older snapshots are flagged Stale. If no feed returns a verified rate, Pipstine blocks blind output and prompts you to enter a verified manual rate.',
        ],
      },
    ],
    calculatorPresetLabel: 'Test Multi-Currency Conversion',
  },
  {
    slug: 'multi-asset-contract-specifications',
    title: 'Multi-Asset Contract Specifications: Metals, Indices, Energy, and Commodities',
    shortTitle: 'Multi-Asset Contract Specs',
    category: 'Multi-Asset Specs',
    readingTime: '8 min read',
    lastReviewed: EDITORIAL_REVIEW_DATE,
    summary:
      'Why Forex pip math cannot be used on Gold, US30, NAS100, GER40, WTI Oil, or Coffee—and how broker contract sizes, tick sizes, and point values differ across asset classes.',
    metaDescription:
      'Contract specification guide for XAU/USD Gold, Silver, US30, US500, NAS100, GER40, UK100, WTI Crude Oil, Natural Gas, Copper, and Coffee CFDs and futures.',
    keywords: [
      'XAUUSD lot size',
      'US30 point value',
      'GER40 contract size',
      'WTI crude oil position size',
      'multi-asset specifications',
    ],
    keyTakeaways: [
      'Metals, indices, energy, and commodities use contract sizes, tick sizes, and point values—never Forex pips.',
      'CFD contract multipliers differ drastically from exchange-traded futures (e.g., 1 USD/pt NAS100 CFD vs $20/pt CME NQ futures).',
      'Ambiguous venues like Arabica Coffee require manual contract confirmation so wrong multipliers are never guessed.',
    ],
    sections: [
      {
        heading: 'Precious Metals (Gold, Silver, Platinum)',
        paragraphs: [
          'Spot Gold (XAU/USD) at standard CFD brokers uses 100 troy ounces per 1.00 lot with a 0.01 tick size ($1.00 per tick per lot, or $100 per $1.00 price move). However, retail mini/unit gold accounts or CME Micro Gold futures (MGC) use 10 troy ounces or 1 troy ounce contracts.',
          'Silver (XAG/USD) uses 5,000 troy ounces per standard lot on many brokers (meaning a $0.01 move equals $50 per standard lot), while mini profiles use 1,000 ounces.',
        ],
      },
      {
        heading: 'Equity Indices (US30, US500, NAS100, GER40, UK100)',
        paragraphs: [
          'Equity indices quote in index points and settle in their local market currency—USD for US30, US500, and NAS100; EUR for GER40 (DAX 40); and GBP for UK100 (FTSE 100). Never assume an index settles in USD unless your broker explicitly converts the contract.',
        ],
        table: {
          headers: ['Instrument', 'CFD Baseline', 'Exchange Futures Profile', 'Settlement Currency'],
          rows: [
            ['XAU/USD (Gold)', '100 oz ($1.00 / 0.01 tick)', 'CME MGC: 10 oz ($1.00 / 0.10 tick)', 'USD'],
            ['US30 (Dow)', '1 contract ($1.00 / point)', 'CBOT E-mini YM: $5/pt · Micro MYM: $0.50/pt', 'USD'],
            ['US500 (S&P 500)', '1 contract ($1.00 / point)', 'CME ES: $50/pt · Micro MES: $5/pt', 'USD'],
            ['NAS100 (Nasdaq)', '1 contract ($1.00 / point)', 'CME NQ: $20/pt · Micro MNQ: $2/pt', 'USD'],
            ['GER40 (DAX 40)', '1 contract (€1.00 / point)', 'Eurex FDAX: €25/pt · FDXM: €5/pt', 'EUR'],
            ['UK100 (FTSE)', '1 contract (£1.00 / point)', 'ICE FTSE Z: £10/pt', 'GBP'],
            ['WTI Crude Oil', '1,000 bbl or 100 bbl Mini', 'NYMEX CL: 1,000 bbl · Micro MCL: 100 bbl', 'USD'],
          ],
        },
      },
      {
        heading: 'Energy, Copper, and Manual Commodity Safeguards',
        paragraphs: [
          'Energy contracts like WTI and Brent Crude typically scale at 1,000 barrels (or 100 barrels for Mini/Micro CFDs), whereas Natural Gas (NATGAS) uses 10,000 MMBtu (or 1,000 MMBtu Mini) and Copper uses 25,000 lbs.',
          'For instruments where broker conventions vary by 100x—such as Arabica Coffee (quoted in US cents/lb on ICE futures vs dollars/lb on certain CFDs)—Pipstine disables automatic defaults and requires you to confirm Contract Size, Tick Size, Volume Step, and Minimum Volume directly from your broker specification sheet.',
        ],
      },
    ],
    calculatorPresetLabel: 'Explore Multi-Asset Specs',
  },
  {
    slug: 'risk-management-drawdown-discipline',
    title: 'Risk Management, Drawdown Math, Stop-Loss Distance, and Risk-to-Reward',
    shortTitle: 'Risk, Drawdown & R:R Discipline',
    category: 'Risk Management',
    readingTime: '6 min read',
    lastReviewed: EDITORIAL_REVIEW_DATE,
    summary:
      'Examine the compounding math behind losing streaks, why recovery percentages grow exponentially, how stop-loss placement drives volume, and how to evaluate gross vs net Risk-to-Reward.',
    metaDescription:
      'Understand risk per trade, drawdown recovery math, stop-loss distance vs lot size, and gross vs net Risk-to-Reward ratios.',
    keywords: [
      'risk management',
      'drawdown recovery',
      'risk to reward ratio',
      'stop loss distance',
      'break even win rate',
    ],
    keyTakeaways: [
      'Losing 50% of an account requires a +100% return just to return to breakeven.',
      'Risking 1% per trade leaves 90.44% of equity intact after 10 consecutive losses; risking 5% leaves only 59.87%.',
      'Evaluate Take-Profit setups using Net Risk-to-Reward after spread, commission, and slippage.',
    ],
    sections: [
      {
        heading: 'Asymmetric Drawdown Recovery Math',
        paragraphs: [
          'Capital drawdowns hurt asymmetrically because each loss shrinks the remaining base required to earn back prior equity. Under fixed-fractional risk per trade r, equity remaining after n consecutive losses equals Balance × (1 - r)^n:',
        ],
        table: {
          headers: ['Risk / Trade', 'Equity After 5 Losses', 'Equity After 10 Losses', 'Gain Needed to Recover 10 Losses'],
          rows: [
            ['0.50%', '97.52%', '95.11%', '+5.14%'],
            ['1.00%', '95.10%', '90.44%', '+10.57%'],
            ['2.00%', '90.39%', '81.71%', '+22.39%'],
            ['5.00%', '77.38%', '59.87%', '+67.02%'],
            ['10.00%', '59.05%', '34.87%', '+186.81%'],
          ],
        },
      },
      {
        heading: 'Stop-Loss Distance Determines Lot Size — Not Vice Versa',
        paragraphs: [
          'Set your stop-loss at the price level that objectively invalidates your trade thesis (for example, beyond market structure, volatility range, or support/resistance). Once that distance is chosen, adjust lot size downward for wider stops and upward for tighter stops so dollar risk remains constant.',
          'Widening a stop-loss after entry without reducing size immediately increases monetary risk beyond your budget.',
        ],
      },
      {
        heading: 'Assessing Risk-to-Reward & Required Win Rate',
        paragraphs: [
          'Risk-to-Reward (R:R) compares expected profit at Take-Profit against risk at Stop-Loss. Ignoring spread and commissions makes tight-stop trades look more favorable than they actually are:',
        ],
        formula: 'Break-Even Win Rate = 1 ÷ (1 + Net Risk-to-Reward Ratio)',
        bullets: [
          '1 : 1.00 Net R:R requires > 50.0% win rate to achieve positive expectancy.',
          '1 : 2.00 Net R:R requires > 33.3% win rate to achieve positive expectancy.',
          '1 : 3.00 Net R:R requires > 25.0% win rate to achieve positive expectancy.',
        ],
      },
    ],
    calculatorPresetLabel: 'Calculate R:R and Net Risk',
  },
  {
    slug: 'worked-position-sizing-tutorials',
    title: 'Step-by-Step Position Sizing Tutorials Across Accounts & Asset Classes',
    shortTitle: 'Worked Calculation Tutorials',
    category: 'Practical Tutorials',
    readingTime: '8 min read',
    lastReviewed: EDITORIAL_REVIEW_DATE,
    summary:
      'Five verified step-by-step position sizing walkthroughs spanning Forex majors, JPY pairs, Spot Gold in EUR, DAX 40 in USD, and spread/commission-adjusted stops.',
    metaDescription:
      'Step-by-step worked position sizing examples for EUR/USD, USD/JPY, XAU/USD Gold, GER40 DAX, and tight stops with trading costs.',
    keywords: [
      'position sizing examples',
      'lot size tutorial',
      'gold lot size calculation',
      'usd jpy pip value example',
      'ger40 position size',
    ],
    keyTakeaways: [
      'Every example below uses Pipstine’s exact mathematical pipeline and strict downward floor rounding.',
      'Small differences in stop distance, settlement currency, or broker step increment change optimal lot volume substantially.',
    ],
    sections: [
      {
        heading: 'Tutorial 1: EUR/USD Buy on a $5,000 USD Account (1.5% Risk)',
        paragraphs: [
          'Account Balance: $5,000 USD · Risk: 1.5% ($75.00 planned risk) · Entry: 1.08500 · Stop-Loss: 1.08250 (25.0 pips / 250 ticks) · Standard 100,000-unit lot · 0.01 volume step.',
        ],
        formula: '25.0 pips × $10.00/pip = $250.00 risk per lot → $75.00 ÷ $250.00 = 0.30 standard lots',
        bullets: [
          'Recommended Position Size: 0.30 lots (30,000 EUR).',
          'Actual Monetary Risk: $75.00 USD (1.50% of account).',
        ],
      },
      {
        heading: 'Tutorial 2: USD/JPY Buy on a $10,000 USD Account (Entry-Derived Conversion)',
        paragraphs: [
          'Account Balance: $10,000 USD · Risk: 1.0% ($100.00) · Entry: 150.000 · Stop-Loss: 149.500 (50.0 pips) · Standard 100,000-unit lot · Volume step: 0.01.',
          'Because USD/JPY profits settle in JPY while the account is in USD, 1,000 JPY per pip converts at 1 / 150.000 = 0.006666... USD/JPY, giving $6.6667/pip per standard lot.',
        ],
        formula: '50.0 pips × (1,000 ÷ 150) = $333.3333/lot → $100 ÷ $333.3333 = 0.3000 lots',
        bullets: [
          'Recommended Position Size: 0.30 lots (30,000 USD).',
          'Actual Monetary Risk: $100.00 USD (1.00% of account).',
        ],
      },
      {
        heading: 'Tutorial 3: XAU/USD (Gold) Buy on a €20,000 EUR Account',
        paragraphs: [
          'Account Balance: €20,000 EUR · Risk: 1.0% (€200.00) · Instrument: XAU/USD (100 troy oz/lot, 0.01 tick size) · Entry: 2650.00 · Stop-Loss: 2642.00 ($8.00 distance = 800 ticks) · USD → EUR rate: 0.9200.',
          'In USD, an $8.00 move on 100 oz costs $800.00 per standard lot. Multiplying by 0.9200 EUR/USD converts risk per lot into €736.00.',
        ],
        formula: '€200.00 ÷ €736.00 = 0.271739... → Strict floor (0.01 step) = 0.27 lots (27 troy oz)',
        bullets: [
          'Recommended Position Size: 0.27 lots (27 XAU oz).',
          'Actual Monetary Risk: 0.27 × €736.00 = €198.72 EUR (0.99% of account — never rounds up to 0.28).',
        ],
      },
      {
        heading: 'Tutorial 4: GER40 (DAX 40) CFD on a $15,000 USD Account',
        paragraphs: [
          'Account Balance: $15,000 USD · Risk: 1.0% ($150.00) · Instrument: GER40 Cash CFD (€1/point, 0.01 volume step) · Entry: 20100.0 · Stop-Loss: 20040.0 (60.0 points) · EUR → USD rate: 1.0800.',
        ],
        formula: '60.0 pts × €1.00 × 1.0800 = $64.80/contract → $150.00 ÷ $64.80 = 2.3148... → 2.31 contracts',
        bullets: [
          'Recommended Position Size: 2.31 contracts.',
          'Actual Monetary Risk: 2.31 × $64.80 = $149.69 USD (1.00%).',
        ],
      },
      {
        heading: 'Tutorial 5: Tight Stop with Additive Spread & Commission (EUR/USD)',
        paragraphs: [
          'Account Balance: $10,000 USD · Risk: 1.0% ($100.00) · Entry: 1.08500 · Stop-Loss: 1.08400 (10.0 pips) · Additive Spread: 12 ticks (1.2 pips = $12/lot) · Commission: $7.00 USD per lot.',
          'Without trading costs, a 10-pip stop equals $100/lot → 1.00 lot. Adding $12.00 spread and $7.00 commission raises risk per lot to $119.00:',
        ],
        formula: '$100.00 ÷ ($100.00 + $12.00 + $7.00) = 0.840336... → Floored to 0.84 lots',
        bullets: [
          'Recommended Position Size: 0.84 lots (84,000 EUR).',
          'Stop-Loss Price Loss: $84.00 · Spread Cost: $10.08 · Commission: $5.88 · Total Net Risk: $99.96 USD.',
        ],
      },
    ],
    calculatorPresetLabel: 'Reproduce Tutorials in Calculator',
  },
  {
    slug: 'trading-costs-spread-commission-impact',
    title: 'How Spread, Commission, and Slippage Change Optimal Position Size',
    shortTitle: 'Spread, Commission & Slippage',
    category: 'Risk Management',
    readingTime: '5 min read',
    lastReviewed: EDITORIAL_REVIEW_DATE,
    summary:
      'Compare Pipstine’s additive spread vs embedded spread modes, commission currency conversion, and why tight intraday stops require friction-adjusted sizing.',
    metaDescription:
      'Learn how bid-ask spread, broker commissions, and slippage ticks affect position size, net monetary risk, and net Risk-to-Reward ratio.',
    keywords: [
      'spread position sizing',
      'commission per lot',
      'slippage risk',
      'net risk to reward',
    ],
    keyTakeaways: [
      'On Raw/ECN accounts, per-lot commissions should be included inside Risk Budget calculations.',
      'Use "Add Spread Cost to Risk" when your entered Stop-Loss does not already pad for bid/ask spread.',
      'Pipstine separately computes Gross R:R (price movement only) and Net R:R (after spread, commission, and slippage).',
    ],
    sections: [
      {
        heading: 'Two Ways Traders Account for Bid-Ask Spread',
        paragraphs: [
          'Brokers execute Buy entries at the Ask price and exit Buy stop-losses at the Bid price (and vice versa for Sells), creating an immediate spread cost upon opening a position.',
        ],
        bullets: [
          'Included in Entry & SL: Select this when your entered Entry/Stop-Loss levels already represent actual execution prices including spread.',
          'Add Spread Cost to Risk: Select this when your prices come from mid/chart quotes and you want spread ticks added directly to risk per lot.',
        ],
      },
      {
        heading: 'Commission Currency Conversion & Net R:R',
        paragraphs: [
          'ECN brokers frequently charge fixed round-turn commissions (such as $7.00 USD per 1.00 standard lot). If your trading account is funded in GBP, EUR, or NGN while commission bills in USD, Pipstine converts that USD commission into your account currency before deducting it from available risk per lot.',
          'Including spread, commission, and estimated slippage ticks ensures your net loss at stop-out never surprises your account balance and reveals whether narrow Take-Profit targets remain worthwhile after fees.',
        ],
      },
    ],
    calculatorPresetLabel: 'Model Costs in Calculator',
  },
];

export function getArticleBySlug(slug: string): EducationalArticle | undefined {
  return EDUCATIONAL_ARTICLES.find((a) => a.slug === slug);
}

export function getRelatedArticles(
  currentSlug: string,
  limit = 3
): EducationalArticle[] {
  const current = getArticleBySlug(currentSlug);
  const others = EDUCATIONAL_ARTICLES.filter((a) => a.slug !== currentSlug);
  if (!current) return others.slice(0, limit);

  const sameCat = others.filter((a) => a.category === current.category);
  const diffCat = others.filter((a) => a.category !== current.category);
  return [...sameCat, ...diffCat].slice(0, limit);
}
