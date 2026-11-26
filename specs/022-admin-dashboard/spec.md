# Feature Specification: Admin Dashboard with Store Statistics

**Feature Branch**: `022-admin-dashboard`

**Created**: 2026-11-26

**Status**: Draft

**Input**: User description: "Admin dashboard with store statistics. Summary cards: total sales, order count, average order value, and new customers. Date range filter: today, last 7 days, last 30 days, and custom. Orders per day chart. Top selling products. Orders by status, and low stock alerts. Cancelled and unpaid orders are not counted as sales. Keep its design consistent; use the design-taste-frontend skill for any new UI. Out of scope: exporting reports and visitor analytics."

## Clarifications

### Session 2026-11-26

- Q: Should a cash-on-delivery order count as a sale only once it's delivered and paid, or as soon as it's placed (if not cancelled)? → A: Only paid orders count: card orders once paid, cash orders once delivered (paid).
- Q: When a cash order is delivered (and paid) days after it was placed, should its sale count on the day it was placed or the day it was paid? → A: The day it was paid (cash: day delivered; card: day the payment succeeded); past days never change.
- Q: Should the orders per day chart count paid sales or every order placed that day (except cancelled)? → A: Every non-cancelled order placed that day, to show crowded days; the chart is titled "Orders placed per day" and the order count card is renamed "Paid orders".

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See how the store is doing at a glance (Priority: P1)

A staff member opens the admin panel and, at the top of its home page, sees four summary cards for the
chosen period: total sales, paid orders, average order value, and new customers. By default the
period is the last 7 days. Cancelled orders and unpaid orders never add to sales.

**Why this priority**: These four numbers answer the first question every store owner has ("how are we
doing?") and are the core of the request. On their own they already make the dashboard useful.

**Independent Test**: Arrange orders in known states (paid, unpaid, cancelled, delivered cash order) and
new accounts across several days, open the admin home page, and compare each card with the expected
numbers.

**Acceptance Scenarios**:

1. **Given** paid orders totalling 250.00 in the last 7 days and one cancelled paid order of 80.00,
   **When** the staff member opens the dashboard, **Then** total sales shows 250.00 and the cancelled
   order is not counted in total sales, paid orders, or average order value.
2. **Given** an order that is still unpaid in the period, **When** the dashboard is shown, **Then** it is
   not counted as a sale (FR-006 says which orders count as sales).
3. **Given** 4 orders that count as sales totalling 200.00, **When** the dashboard is shown, **Then**
   paid orders is 4 and average order value is 50.00.
4. **Given** no orders that count as sales in the period, **When** the dashboard is shown, **Then**
   total sales, paid orders, and average order value show zero, never an error.
5. **Given** 3 customer accounts created in the period and 1 created before it, **When** the dashboard is
   shown, **Then** new customers shows 3.
6. **Given** a staff member viewing the dashboard in Arabic, **When** the page loads, **Then** every
   label is in Arabic, the layout reads right to left, and numbers, money, and dates follow the store's
   existing formatting rules (Western digits, store currency).

---

### User Story 2 - Choose the period (Priority: P1)

The staff member switches the period between Today, Last 7 days, Last 30 days, and a Custom range with a
start and end date. Every period-based section (cards, chart, top products, orders by status) updates to
the chosen period, and the chosen period is shown clearly.

**Why this priority**: Without a period the numbers have no meaning; the four choices were explicitly
requested.

**Independent Test**: With orders on known days, select each preset and a custom range, and check that
all period-based sections change together and match the expected values.

**Acceptance Scenarios**:

1. **Given** the dashboard on "Last 7 days", **When** the staff member selects "Today", **Then** all
   period-based sections show only today's data, and "Today" is shown as selected.
2. **Given** the staff member chooses Custom with start 2026-11-01 and end 2026-11-15, **When** they
   apply it, **Then** every period-based section covers exactly those 15 days, both ends included.
3. **Given** a custom range whose end is before its start, that includes a future day, or that is longer
   than 366 days, **When** they apply it, **Then** a translated message explains what to fix.
4. **Given** a chosen period, **When** the staff member reloads the page or shares its address with
   another staff member, **Then** the same period is shown.
5. **Given** a browser without JavaScript, **When** the staff member picks a preset or applies a custom
   range, **Then** it still works.

---

### User Story 3 - See orders placed per day (Priority: P2)

Below the cards, a chart titled "Orders placed per day" shows how many orders were placed on each day of
the chosen period, paid or not (cancelled orders left out), so the staff member can spot crowded and
quiet days. It measures something different from the "Paid orders" card, and its title says so.

**Why this priority**: Explicitly requested and useful for planning stock and couriers, but the summary
cards already give the headline numbers.

**Independent Test**: With orders on known days (including a day with none), view the chart for a period
and check each day's value, including zeros.

**Acceptance Scenarios**:

1. **Given** the last 7 days with orders placed on 5 of them, **When** the chart is shown, **Then** it
   has 7 days, the 2 days without orders show zero, and each day's value is the number of orders placed
   that day.
2. **Given** the page in Arabic, **When** the chart is shown, **Then** time runs from right to left,
   labels are translated, and dates use the store's date format.
3. **Given** a staff member using a screen reader or only a keyboard, **When** they reach the chart,
   **Then** the same per-day numbers are available to them as text.
4. **Given** "Today" is selected, **When** the chart is shown, **Then** it shows the single day without
   breaking the layout.
5. **Given** a cash order placed today and not yet delivered, and an order placed today and then
   cancelled, **When** the chart is shown, **Then** today counts the cash order and not the cancelled
   one, while the "Paid orders" card counts neither.

---

### User Story 4 - See the best-selling products (Priority: P2)

A list shows the top selling products in the chosen period: name, units sold, and sales amount, best
first. Each product links to its admin page.

**Why this priority**: Tells the owner what to stock and promote; explicitly requested.

**Independent Test**: Arrange orders for several products with known quantities (including some in a
cancelled order), view the list, and check the order and numbers.

**Acceptance Scenarios**:

1. **Given** orders that count as sales with product A × 6, product B × 9, and product C × 2, **When** the
   list is shown, **Then** it reads B (9), A (6), C (2), each with its sales amount.
2. **Given** product A also appears in a cancelled or unpaid order, **When** the list is shown, **Then**
   those units are not counted.
3. **Given** more than 10 products sold, **When** the list is shown, **Then** only the top 10 appear.
4. **Given** a product that has since been deleted, **When** the list is shown, **Then** it still appears
   under the name it was sold with, without a link.
5. **Given** two products with the same units sold, **When** the list is shown, **Then** the one with the
   higher sales amount comes first, and the order never changes between page loads.
6. **Given** no sales in the period, **When** the list is shown, **Then** a short translated message says
   nothing was sold in this period.

---

### User Story 5 - See orders by status and stock that needs attention (Priority: P3)

The dashboard shows how many of the period's orders are in each of the five statuses (Pending, Preparing,
Out for delivery, Delivered, Cancelled), each linking to the order list filtered by that status. It also
shows low stock alerts: products that are out of stock or running low right now, each linking to the
product's admin page.

**Why this priority**: Both turn the dashboard into a to-do list (orders to move along, products to
restock). The admin home page already shows how many products are low or out of stock, so this extends
what exists.

**Independent Test**: Arrange orders in each status and products at, below, and above the low-stock
level, then check the counts, the alert list, and that each link opens the matching page.

**Acceptance Scenarios**:

1. **Given** orders placed in the period in each status, **When** the dashboard is shown, **Then** each
   status shows its count, including Cancelled, and statuses with no orders show 0.
2. **Given** the staff member selects a status count, **When** the link opens, **Then** the order list
   shows orders with that status.
3. **Given** products with stock 0, stock at the low-stock level, and stock above it, **When** the alerts
   are shown, **Then** the first two appear (out of stock first, then lowest stock first) and the third
   does not.
4. **Given** a different period is chosen, **When** the alerts are shown, **Then** they are unchanged:
   stock alerts always describe stock right now.
5. **Given** no product is low or out of stock, **When** the dashboard is shown, **Then** a short
   translated message says stock is fine.
6. **Given** more than 10 alerts, **When** the dashboard is shown, **Then** it shows the 10 most urgent
   and a link to the full list of low and out-of-stock products.

---

### Edge Cases

- **Day boundaries**: days start and end at midnight in the store's time zone, not the server's or the
  staff member's. An order placed at 23:30 store time counts on that day.
- **Which day a sale belongs to**: the day it was paid. A cash order placed on Monday and delivered on
  Wednesday is a Wednesday sale; past days' figures never grow later. Orders by status (FR-015) and the
  orders placed per day chart (FR-012) use the day the order was placed.
- **A delivered cash order moved back** out of Delivered (a staff correction) stops being a sale, because
  it is unpaid again.
- **Orders that change later**: a sale that is later cancelled stops counting the next time the
  dashboard is loaded; figures always reflect the orders' current state.
- **Refunds**: a cancelled paid card order (awaiting or after a refund) is never a sale.
- **Discounts and delivery fee**: sales use the amount the customer pays for the order (after any
  discount, including the delivery fee). The top products list uses item amounts (price × quantity at the
  time of the order), so its amounts need not add up to total sales.
- **Overdue unpaid card orders** are cancelled by the store's existing payment rules before the figures
  are read, so the dashboard never counts an order that should already be cancelled.
- **Empty store**: a store with no orders, customers, or products shows zeros and empty-state messages,
  never errors.
- **Large numbers**: very large totals and counts fit their cards on a phone without overflowing.
- **New customers**: staff accounts do not count; deleted accounts are not counted.
- **Broken addresses**: a tampered or unreadable period in the page address shows the default period
  (Last 7 days) rather than an error.
- **Access**: only admins see the dashboard; others are refused exactly like every other admin page, and
  the page is never indexed by search engines.

## Requirements *(mandatory)*

### Functional Requirements

**Access and placement**

- **FR-001**: The dashboard MUST be the admin panel's home page and MUST be shown only to admins, with the
  same access rules as every other admin page (including logging in again after the existing admin
  session limit).
- **FR-002**: The links to every admin section and the notices (stock, refunds needed, reviews awaiting)
  that the admin home page shows today MUST remain reachable from the dashboard. (Revised 2026-11-26:
  the section tabs at the top, with Dashboard as the first tab, are the links to every section; the
  section cards that repeated them are removed.)

**Period**

- **FR-003**: Staff MUST be able to choose the period: Today, Last 7 days (the default), Last 30 days, or
  Custom (start and end date, both included). "Last 7 days" and "Last 30 days" end with today. Days are
  counted in the store's time zone.
- **FR-004**: A custom range MUST NOT start after it ends, MUST NOT include a future day, and MUST NOT be
  longer than 366 days. An invalid custom range MUST show a translated, actionable message; an
  unreadable period in the page address MUST fall back to the default.
- **FR-005**: The chosen period MUST be kept in the page address, so a reload or a shared link shows the
  same period, and choosing a period MUST work without JavaScript.

**What counts as a sale**

- **FR-006**: An order counts as a sale when it is not cancelled and is paid: a card order once its
  payment has succeeded, a cash-on-delivery order once it is delivered (the courier has collected the
  money). A sale belongs to the day it was paid (store time zone): for a card order the day its payment
  succeeded, for a cash order the day it was delivered. A period's sales are the sales paid in that
  period. Cash orders still on their way are not sales; they appear in orders by status (FR-015)
  and in the orders placed per day chart (FR-012).
- **FR-007**: Cancelled orders MUST NEVER count as sales, whatever their payment state (including paid
  card orders awaiting or after a refund). Unpaid card orders, including failed payments, MUST NOT count.

**Summary cards**

- **FR-008**: Total sales MUST be the sum of the amounts customers pay for the orders that count as sales
  (after discounts, including delivery fees), in the store currency.
- **FR-009**: The "Paid orders" card MUST show the number of orders that count as sales (FR-006). It is
  labelled "Paid orders", not "Orders", so it is not confused with the chart (FR-012).
- **FR-010**: Average order value MUST be total sales divided by paid orders, rounded to the currency's
  smallest unit, and MUST show zero when there are no sales.
- **FR-011**: New customers MUST be the number of customer accounts created in the period, excluding
  staff accounts.

**Orders placed per day**

- **FR-012**: The dashboard MUST show a chart titled "Orders placed per day" with, for every day of the
  period (zero days included), the number of orders placed that day (store time zone) that are not
  cancelled, whether paid or not. It does not follow the sale rules of FR-006.
- **FR-013**: The chart's numbers MUST also be available as text to keyboard and screen-reader users, and
  the chart MUST read right to left in Arabic.

**Top products**

- **FR-014**: The dashboard MUST list up to 10 top selling products of the period, from orders that count
  as sales, ranked by units sold, then by item sales amount, then by name. Each row MUST show the product
  name, units sold, and item sales amount, and MUST link to the product's admin page when the product
  still exists. A deleted product MUST appear under the name it was sold with.

**Orders by status**

- **FR-015**: The dashboard MUST show, for orders placed in the period, the count in each of the five
  order statuses (all five always shown, zero included), each linking to the admin order list filtered by
  that status.

**Low stock alerts**

- **FR-016**: The dashboard MUST show current stock alerts, independent of the chosen period: products
  that are out of stock or at or below the store's existing low-stock level, out of stock first, then by
  lowest stock, up to 10, each with its stock count and a link to its admin page, plus a link to the full
  list when there are more.

**Presentation**

- **FR-017**: All text MUST come from the store's translations in English and Arabic; the layout MUST be
  right-to-left safe; numbers, money, and dates MUST use the store's existing formatting rules.
- **FR-018**: The dashboard MUST follow the existing admin design (colors, type, spacing, cards, icons,
  motion), MUST be designed for phones first, and every new piece MUST appear in the style guide.
- **FR-019**: Every section MUST have a translated empty state for when there is nothing to show.
- **FR-020**: The figures MUST reflect current data each time the page is loaded, after the existing step
  that cancels overdue unpaid card orders.

### Key Entities

- **Period**: a preset (Today, Last 7 days, Last 30 days) or a custom start and end date, read in the
  store's time zone; every period-based figure uses the same period.
- **Sale**: an order that counts toward sales (FR-006, FR-007); its amount is the order total.
- **Summary**: total sales, paid orders, average order value, and new customers for a period.
- **Daily orders placed**: one entry per day of the period with the number of non-cancelled orders
  placed that day.
- **Top product**: a product (or the name it was sold with), units sold, and item sales amount.
- **Status count**: one of the five order statuses with the number of orders placed in the period.
- **Stock alert**: a product that is out of stock or low, with its current stock.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For any arranged set of orders and accounts, every figure on the dashboard (cards, each
  chart day, top products, status counts, alerts) matches the value worked out by hand from FR-006 to
  FR-016, in both languages.
- **SC-002**: No cancelled or unpaid order ever changes total sales, paid orders, average order value,
  or top products; no cancelled order ever appears in the orders placed per day chart.
- **SC-003**: A staff member can switch to any preset period in one action and apply a custom range in
  under 30 seconds.
- **SC-004**: The dashboard shows its figures within 2 seconds for a store with one year of history and
  10,000 orders.
- **SC-005**: The dashboard has no sideways scrolling and no cut-off figures at widths from 320 px to
  desktop, in English and Arabic, and has no serious accessibility issues.
- **SC-006**: A non-admin never sees any figure from the dashboard.

## Assumptions

- The admin panel's home page becomes the dashboard; the notices stay on it, and the section tabs are
  its links to every section (the repeated section cards were removed on 2026-11-26).
- "Sales" means the amount the customer pays for the order (after discount, including the delivery fee).
  Refunds are never partial in this store, and a refunded order is always a cancelled one.
- A sale belongs to the day it was paid (store time zone); orders by status and the orders placed per
  day chart use the day placed.
- No comparison with the previous period, goals, or trend arrows; they were not requested.
- The low-stock level is the store's existing one, and "out of stock" means zero stock, as staff already
  see in the product list.
- Top products are ranked by units sold, the usual meaning of "top selling".
- New customers are accounts created in the period (by any login method), excluding admins, whether or
  not they ordered.
- Out of scope: exporting reports, visitor analytics (page views, traffic sources, conversion rates), and
  periods longer than 366 days.
- Depends on: existing admin access rules, order statuses and payment states, stock levels, the store's
  time zone and currency, and the existing number and date formatting.
