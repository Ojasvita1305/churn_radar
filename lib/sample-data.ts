import { DATA_COLUMNS } from './constants';

export type Cell = string | number;

export const TEMPLATE_FILENAME = 'churn-radar-template.xlsx';
export const SAMPLE_FILENAME = 'churn-radar-sample-data.xlsx';

/** Shift a UTC date by whole days and return YYYY-MM-DD. */
function shift(asOf: Date, days: number): string {
  const d = new Date(Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth(), asOf.getUTCDate()));
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

type Row = Record<string, Cell>;

const POSITIVE_MESSAGES = [
  'The face wash feels gentle and my skin feels fresh. Very happy with my order.',
  'Love the sunscreen. It absorbs quickly and arrived on time.',
  'Great shampoo, my hair feels clean and soft. Will order again.',
  'The body lotion is light and works well for me. Thank you.',
  'Order arrived on time and the soap smells fresh. Happy customer.',
  'I have used the serum for two weeks and I am happy with it.',
  'The face cream is moisturising and arrived right on time.',
  'Everything was neatly packed and delivered on time. Thank you.',
  'The body wash is mild and I enjoy using it every day.',
  'Good product, quick delivery and easy ordering. No issues at all.',
  'My skin feels soft after using the face cream. Will buy again.',
  'The shampoo cleans well and leaves my hair feeling fresh.',
  'Happy with my purchase. Delivery was quick and the product suits me.',
  'Second order and still happy with the quality.',
  'Order received on time. The product is as described.',
  'Great experience overall, thank you.',
  'The sunscreen is light and easy to apply. No problems.',
  'Product arrived on time and in good condition.',
  'Enjoying the body wash, it feels refreshing.',
  'Very satisfied with my order and the quick delivery.',
  'The soap is gentle and lasts long. Happy with it.',
  'Good quality and fast delivery, will order again.',
  'My order arrived on time and the product is lovely.',
  'Everything looks good, thank you for the quick dispatch.',
  'The serum feels nice and light on my skin.',
  'Nice product, arrived on time and in good condition.',
  'The face wash is mild and leaves my skin feeling clean.',
  'Really pleased with the sunscreen and the fast delivery.',
  'Love the body lotion, it absorbs well.',
  'The shampoo smells fresh and my hair feels great.',
  'Will definitely order again. Everything was smooth.',
];

const PRODUCT_ROTATION = [
  'Face wash',
  'Face cream',
  'Sunscreen',
  'Shampoo',
  'Soap',
  'Body wash',
  'Body lotion',
  'Serum',
];

function productFor(n: number): string {
  return PRODUCT_ROTATION[(n - 1) % PRODUCT_ROTATION.length];
}

function buildValidRows(asOf: Date): Row[] {
  const s = (days: number) => shift(asOf, days);

  const r = (id: string, product: string, overrides: Row = {}): Row => ({
    customer_id: id,
    product,
    order_date: s(-10),
    expected_delivery_date: s(-6),
    delivery_date: s(-6),
    payment_status: 'paid',
    refill_status: 'reordered',
    rating: 5,
    last_message: '',
    complaint_count: 0,
    complaint_status: 'resolved',
    ...overrides,
  });

  const rows: Row[] = [];

  // C001-C003: skin reaction (AI, priority 1)
  rows.push(
    r('C001', 'Face wash', {
      order_date: s(-20),
      expected_delivery_date: s(-16),
      delivery_date: s(-16),
      rating: 4,
      last_message:
        'After using the face wash for three days my face is burning and I have a red rash with small breakouts.',
    }),
    r('C002', 'Face cream', {
      order_date: s(-18),
      expected_delivery_date: s(-14),
      delivery_date: s(-14),
      rating: 5,
      last_message:
        'I got a skin reaction from the face cream: itching, redness and burning on my cheeks.',
    }),
    r('C003', 'Body lotion', {
      order_date: s(-16),
      expected_delivery_date: s(-12),
      delivery_date: s(-12),
      rating: 4,
      last_message:
        'There is a rash on my arms and the skin feels like it is burning after I used the lotion.',
    }),
  );

  // C004-C006: switching brand or cancelling (AI, priority 2)
  rows.push(
    r('C004', 'Shampoo', {
      order_date: s(-15),
      expected_delivery_date: s(-11),
      delivery_date: s(-11),
      rating: 4,
      last_message: 'I have decided to switch to another brand because I am not happy with this one.',
    }),
    r('C005', 'Face wash', {
      order_date: s(-14),
      expected_delivery_date: s(-10),
      delivery_date: s(-10),
      rating: 4,
      last_message: 'Please cancel my subscription. I want to stop ordering from you.',
    }),
    r('C006', 'Serum', {
      order_date: s(-13),
      expected_delivery_date: s(-9),
      delivery_date: s(-9),
      rating: 5,
      last_message: 'I am cancelling my account and moving to a different brand.',
    }),
  );

  // C007-C009: damaged, wrong or suspected fake product (AI, priority 2)
  rows.push(
    r('C007', 'Body wash', {
      order_date: s(-12),
      expected_delivery_date: s(-8),
      delivery_date: s(-8),
      rating: 3,
      last_message: 'The bottle arrived cracked and leaking, and the product was damaged.',
    }),
    r('C008', 'Sunscreen', {
      order_date: s(-12),
      expected_delivery_date: s(-8),
      delivery_date: s(-8),
      rating: 4,
      last_message: 'You sent me the wrong product. This is not the sunscreen I ordered.',
    }),
    r('C009', 'Face cream', {
      order_date: s(-11),
      expected_delivery_date: s(-7),
      delivery_date: s(-7),
      rating: 4,
      last_message:
        'The box looks fake and the seal was already open. I think this is a counterfeit product.',
    }),
  );

  // C010-C012: product did not work (AI, priority 3)
  rows.push(
    r('C010', 'Face cream', {
      order_date: s(-18),
      expected_delivery_date: s(-14),
      delivery_date: s(-14),
      rating: 4,
      last_message: 'The face cream did not work for me. My skin is still very dry and flaky.',
    }),
    r('C011', 'Serum', {
      order_date: s(-21),
      expected_delivery_date: s(-17),
      delivery_date: s(-17),
      rating: 4,
      last_message: 'This serum did nothing for my dark spots and there is no tan removal at all.',
    }),
    r('C012', 'Face wash', {
      order_date: s(-17),
      expected_delivery_date: s(-13),
      delivery_date: s(-13),
      rating: 4,
      last_message: 'The face wash left my skin feeling oily and did not work at all.',
    }),
  );

  // C013-C015: dislikes fragrance, lather, texture or packaging (AI, priority 5)
  rows.push(
    r('C013', 'Shampoo', {
      order_date: s(-14),
      expected_delivery_date: s(-10),
      delivery_date: s(-10),
      rating: 4,
      last_message: 'I hate the fragrance of this shampoo, it is too strong for me.',
    }),
    r('C014', 'Body wash', {
      order_date: s(-14),
      expected_delivery_date: s(-10),
      delivery_date: s(-10),
      rating: 4,
      last_message: 'The lather is thin and the texture feels strange on my skin.',
    }),
    r('C015', 'Soap', {
      order_date: s(-14),
      expected_delivery_date: s(-10),
      delivery_date: s(-10),
      rating: 5,
      last_message: 'I really dislike the packaging of this soap, it looks cheap and old-fashioned.',
    }),
  );

  // C016-C019: new issues not on the list (one is a health risk)
  rows.push(
    r('C016', 'Face wash', {
      order_date: s(-9),
      expected_delivery_date: s(-5),
      delivery_date: s(-5),
      rating: 4,
      last_message: 'I was charged twice for my last order. Please check my payment.',
    }),
    r('C017', 'Shampoo', {
      order_date: s(-8),
      expected_delivery_date: s(-4),
      delivery_date: s(-4),
      rating: 3,
      last_message: 'The shampoo gave me severe dizziness and a headache that lasted all day.',
    }),
    r('C018', 'Body wash', {
      order_date: s(-8),
      expected_delivery_date: s(-4),
      delivery_date: s(-4),
      rating: 4,
      last_message: 'My parcel was delivered to an old address and customer support hung up on me.',
    }),
    r('C019', 'Serum', {
      order_date: s(-9),
      expected_delivery_date: s(-5),
      delivery_date: s(-5),
      rating: 4,
      last_message: 'The website keeps crashing every time I try to update my card details.',
    }),
  );

  // C020-C050: no-issue customers, mostly positive messages
  for (let n = 20; n <= 50; n += 1) {
    const id = `C${String(n).padStart(3, '0')}`;
    const message = n >= 46 ? '' : POSITIVE_MESSAGES[(n - 20) % POSITIVE_MESSAGES.length];
    rows.push(
      r(id, productFor(n), {
        payment_status: n % 4 === 0 ? 'cod' : 'paid',
        rating: n % 3 === 0 ? 4 : 5,
        last_message: message,
      }),
    );
  }

  // C051-C063: single code-rule customers (no message, so rules only)
  rows.push(
    // C051 refund pending (rule: no_delivery_or_refund)
    r('C051', 'Face wash', {
      order_date: s(-6),
      expected_delivery_date: s(-2),
      delivery_date: s(-2),
      payment_status: 'refund_pending',
      rating: 5,
    }),
    // C052 paid, expected date passed, delivery not yet made
    r('C052', 'Sunscreen', {
      order_date: s(-8),
      expected_delivery_date: s(-4),
      delivery_date: s(5),
      payment_status: 'paid',
      rating: 4,
    }),
    // C053 two complaints, resolved
    r('C053', 'Shampoo', {
      complaint_count: 2,
      complaint_status: 'resolved',
      rating: 4,
    }),
    // C054 three complaints, one still open
    r('C054', 'Body wash', {
      complaint_count: 3,
      complaint_status: 'open',
      rating: 5,
    }),
    // C055 one complaint still open
    r('C055', 'Soap', {
      complaint_count: 1,
      complaint_status: 'open',
      rating: 5,
    }),
    // C056-C058 ratings of 1 to 3
    r('C056', 'Face cream', { rating: 2 }),
    r('C057', 'Serum', { rating: 3 }),
    r('C058', 'Face wash', {
      rating: 1,
      complaint_count: 1,
      complaint_status: 'resolved',
    }),
    // C059 delivered later than expected
    r('C059', 'Body lotion', {
      order_date: s(-15),
      expected_delivery_date: s(-12),
      delivery_date: s(-8),
      rating: 4,
    }),
    // C060 refill skipped
    r('C060', 'Face cream', {
      order_date: s(-15),
      expected_delivery_date: s(-11),
      delivery_date: s(-11),
      refill_status: 'skipped',
      rating: 4,
    }),
    // C061 refill paused
    r('C061', 'Shampoo', {
      order_date: s(-15),
      expected_delivery_date: s(-11),
      delivery_date: s(-11),
      refill_status: 'paused',
      rating: 5,
    }),
    // C062 refill overdue: Body wash (30 days), ordered 60 days ago
    r('C062', 'Body wash', {
      order_date: s(-60),
      expected_delivery_date: s(-56),
      delivery_date: s(-56),
      refill_status: 'none',
      rating: 4,
    }),
    // C063 refill overdue: Serum (60 days), ordered 80 days ago
    r('C063', 'Serum', {
      order_date: s(-80),
      expected_delivery_date: s(-76),
      delivery_date: s(-76),
      refill_status: 'none',
      rating: 5,
    }),
  );

  // C064-C065: old orders that do not trigger a refill rule
  rows.push(
    r('C064', 'Serum', {
      order_date: s(-50),
      expected_delivery_date: s(-46),
      delivery_date: s(-46),
      refill_status: 'reordered',
      rating: 4,
      last_message: 'The serum is still working well for me. I have already reordered.',
    }),
    r('C065', 'Body wash', {
      order_date: s(-20),
      expected_delivery_date: s(-16),
      delivery_date: s(-16),
      refill_status: 'none',
      rating: 4,
    }),
  );

  // C066-C077: customers with several issues (code and AI together)
  rows.push(
    r('C066', 'Face wash', {
      order_date: s(-18),
      expected_delivery_date: s(-14),
      delivery_date: s(-9),
      rating: 1,
      complaint_count: 1,
      complaint_status: 'open',
      last_message:
        'My face is burning and I have a red rash after using this face wash. The parcel also arrived five days late and I am furious.',
    }),
    r('C067', 'Shampoo', {
      order_date: s(-18),
      expected_delivery_date: s(-14),
      delivery_date: s(-10),
      payment_status: 'cod',
      rating: 2,
      complaint_count: 2,
      complaint_status: 'resolved',
      last_message: 'I have had enough. I am cancelling my subscription and switching to a different brand.',
    }),
    r('C068', 'Body lotion', {
      order_date: s(-10),
      expected_delivery_date: s(-6),
      delivery_date: s(-6),
      payment_status: 'refund_pending',
      rating: 3,
      last_message: 'The body lotion bottle arrived broken and leaking everywhere. I want my money back.',
    }),
    r('C069', 'Serum', {
      order_date: s(-25),
      expected_delivery_date: s(-21),
      delivery_date: s(-21),
      refill_status: 'paused',
      rating: 4,
      complaint_count: 1,
      complaint_status: 'open',
      last_message: 'The serum did nothing for my tan removal and my skin still looks dull.',
    }),
    r('C070', 'Shampoo', {
      order_date: s(-12),
      expected_delivery_date: s(-8),
      delivery_date: s(-8),
      rating: 2,
      refill_status: 'skipped',
      last_message: 'I really dislike the strong fragrance of this shampoo and the lather feels slimy.',
    }),
    r('C071', 'Face cream', {
      order_date: s(-10),
      expected_delivery_date: s(-6),
      delivery_date: s(-6),
      payment_status: 'refund_pending',
      rating: 4,
      complaint_count: 2,
      complaint_status: 'open',
      last_message: 'After two days of using the face cream my skin has a rash and it is itching badly.',
    }),
    r('C072', 'Face wash', {
      order_date: s(-9),
      expected_delivery_date: s(-4),
      delivery_date: s(6),
      rating: 5,
      last_message: 'I am cancelling my order and switching to another brand. Nothing has arrived yet.',
    }),
    r('C073', 'Serum', {
      order_date: s(-10),
      expected_delivery_date: s(-6),
      delivery_date: s(-6),
      rating: 1,
      last_message: 'The website keeps crashing every time I try to update my card details.',
    }),
    r('C074', 'Face wash', {
      order_date: s(-20),
      expected_delivery_date: s(-16),
      delivery_date: s(-12),
      rating: 2,
      last_message: 'After a week of using the face wash I got a red rash and breakouts on my cheeks.',
    }),
    r('C075', 'Sunscreen', {
      order_date: s(-70),
      expected_delivery_date: s(-66),
      delivery_date: s(-66),
      refill_status: 'none',
      rating: 3,
      last_message: 'The sunscreen did not work at all and I still got tanned; my skin also feels oily.',
    }),
    r('C076', 'Body wash', {
      order_date: s(-14),
      expected_delivery_date: s(-10),
      delivery_date: s(-10),
      rating: 4,
      refill_status: 'skipped',
      complaint_count: 1,
      complaint_status: 'open',
      last_message: 'You sent me the wrong item and the seal was already broken.',
    }),
    r('C077', 'Soap', {
      order_date: s(-12),
      expected_delivery_date: s(-8),
      delivery_date: s(-8),
      rating: 3,
      complaint_count: 2,
      complaint_status: 'resolved',
      last_message: 'The packaging is cheap and the texture is sticky. I have complained twice already.',
    }),
  );

  // C078-C097: more no-issue customers
  for (let n = 78; n <= 97; n += 1) {
    const id = `C${String(n).padStart(3, '0')}`;
    const message = n % 3 === 0 ? '' : POSITIVE_MESSAGES[(n - 78 + 1) % POSITIVE_MESSAGES.length];
    rows.push(
      r(id, productFor(n), {
        payment_status: n % 5 === 0 ? 'cod' : 'paid',
        rating: n % 4 === 0 ? 4 : 5,
        last_message: message,
      }),
    );
  }

  return rows;
}

/**
 * 100 simulated rows: 97 valid customers covering every base issue, several
 * multi-issue customers, four new-issue cases and three invalid rows.
 */
export function buildSampleRows(asOf: Date = new Date()): { columns: string[]; rows: Cell[][] } {
  const s = (days: number) => shift(asOf, days);
  const valid = buildValidRows(asOf);
  if (valid.length !== 97) throw new Error(`sample builder expected 97 valid rows, got ${valid.length}`);

  const longMessage =
    'Please help me with my order. ' +
    'It has been a very frustrating experience with this delivery. '.repeat(10);

  const invalid1: Row = {
    customer_id: 'C901',
    product: 'Hair oil',
    order_date: '2026-13-40',
    expected_delivery_date: '',
    delivery_date: '',
    payment_status: 'unpaid',
    refill_status: '',
    rating: 9,
    last_message: '',
    complaint_count: -1,
    complaint_status: 'open',
  };
  const invalid2: Row = {
    customer_id: 'C902',
    product: 'Serum',
    order_date: s(-15),
    expected_delivery_date: s(-11),
    delivery_date: s(-11),
    payment_status: 'pending',
    refill_status: 'cancelled',
    rating: 7,
    last_message: longMessage,
    complaint_count: 1,
    complaint_status: 'open',
  };
  const invalid3: Row = {
    customer_id: 'C005',
    product: 'Face wash',
    order_date: s(-8),
    expected_delivery_date: s(-4),
    delivery_date: s(-4),
    payment_status: 'cod',
    refill_status: 'reordered',
    rating: 5,
    last_message: '',
    complaint_count: 0,
    complaint_status: 'resolved',
  };

  const combined: Row[] = [
    ...valid.slice(0, 18),
    invalid1, // Excel row 20
    ...valid.slice(18, 49),
    invalid2, // Excel row 52
    ...valid.slice(49, 82),
    invalid3, // Excel row 86 (duplicate customer_id C005)
    ...valid.slice(82),
  ];
  if (combined.length !== 100) throw new Error(`sample builder expected 100 rows, got ${combined.length}`);

  const columns = [...DATA_COLUMNS];
  return { columns, rows: combined.map((row) => columns.map((col) => row[col] ?? '')) };
}

/** Template: the exact column headers plus one valid example row. */
export function buildTemplateRows(asOf: Date = new Date()): { columns: string[]; rows: Cell[][] } {
  const s = (days: number) => shift(asOf, days);
  const columns = [...DATA_COLUMNS];
  const example: Row = {
    customer_id: 'C001',
    product: 'Face wash',
    order_date: s(-5),
    expected_delivery_date: s(-1),
    delivery_date: s(-1),
    payment_status: 'paid',
    refill_status: 'reordered',
    rating: 5,
    last_message: 'The face wash feels gentle and arrived on time.',
    complaint_count: 0,
    complaint_status: 'resolved',
  };
  return { columns, rows: [columns.map((col) => example[col] ?? '')] };
}
