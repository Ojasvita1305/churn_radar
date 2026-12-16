/** Base priority list from PRD section 7. Stable ids 1-10 are used by the eval set. */
export const BASE_ISSUES = [
  {
    id: 1,
    name: 'Skin reaction: rash, burning, breakout',
    description:
      'Customer reports a skin reaction such as rash, burning, itching, redness, swelling or a breakout after using a product.',
    priority: 1,
    detected_by: 'ai',
    rule_key: null,
  },
  {
    id: 2,
    name: 'Paid with no delivery after the expected date, or refund pending',
    description:
      'Payment is marked refund pending, or a paid order is still undelivered after its expected delivery date.',
    priority: 1,
    detected_by: 'code',
    rule_key: 'no_delivery_or_refund',
  },
  {
    id: 3,
    name: 'Switching brand or cancelling',
    description:
      'Customer says they are switching to another brand, cancelling their subscription or stopping their orders.',
    priority: 2,
    detected_by: 'ai',
    rule_key: null,
  },
  {
    id: 4,
    name: 'Damaged, wrong or suspected fake product',
    description:
      'Customer received a damaged, leaking, wrong or suspected counterfeit product.',
    priority: 2,
    detected_by: 'ai',
    rule_key: null,
  },
  {
    id: 5,
    name: 'Two or more complaints, or one still open',
    description:
      'The customer has two or more complaints recorded, or one complaint that is still open.',
    priority: 2,
    detected_by: 'code',
    rule_key: 'complaints',
  },
  {
    id: 6,
    name: 'Product did not work: dryness, oiliness, no tan removal',
    description:
      'Customer says the product did not deliver its result, such as dryness, oiliness or no tan removal.',
    priority: 3,
    detected_by: 'ai',
    rule_key: null,
  },
  {
    id: 7,
    name: 'Rating of 1 to 3',
    description: 'The customer gave an order rating of 1, 2 or 3 out of 5.',
    priority: 3,
    detected_by: 'code',
    rule_key: 'low_rating',
  },
  {
    id: 8,
    name: 'Delivered later than expected',
    description: 'The order was delivered after its expected delivery date.',
    priority: 4,
    detected_by: 'code',
    rule_key: 'late_delivery',
  },
  {
    id: 9,
    name: 'Refill skipped, paused or overdue by 7 days',
    description:
      'The refill was skipped or paused, or it is at least 7 days past the due date based on product usage days.',
    priority: 4,
    detected_by: 'code',
    rule_key: 'refill',
  },
  {
    id: 10,
    name: 'Dislikes fragrance, lather, texture or packaging',
    description:
      'Customer complains about the fragrance, lather, texture or packaging of the product.',
    priority: 5,
    detected_by: 'ai',
    rule_key: null,
  },
];
