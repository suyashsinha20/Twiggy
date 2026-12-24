# Twiggy Backend — Development Roadmap

**Project:** Twiggy — AI-Powered Autonomous Food Ordering System  
**Current Phase:** Backend Development  
**Backend Stack:** Node.js, Express.js, TypeScript, MongoDB, Mongoose  
**Validation:** Zod  
**Authentication:** JWT + bcryptjs  
**Architecture:** Service → Controller → Routes → Models

---

# 1. Project Overview

Twiggy is a food ordering platform backend that allows users to discover restaurants, browse menus, manage their profiles, build carts, place orders and track deliveries.

The objective of this phase is to complete a fully functional, secure, scalable and production-ready backend before beginning AI-related development.

## Technology Stack

- Node.js
- Express.js
- TypeScript
- MongoDB Atlas
- Mongoose
- JWT Authentication
- bcryptjs
- Zod Validation
- Helmet
- CORS

---

# 2. Current Backend Progress

The following modules have already been implemented and tested.

## M1. Authentication and User Profile

**Status: Implemented and tested**

Implemented:

- User registration.
- User login.
- Password hashing using bcryptjs.
- JWT token generation.
- JWT authentication middleware.
- Protected routes.
- Fetch authenticated user profile.
- Update user profile.
- Dietary preference management.
- Allergen preference management.
- Default budget management.
- Address management.

Existing files:

```text
src/
├── models/user.model.ts
├── validators/auth.validator.ts
├── services/auth.service.ts
├── controllers/auth.controller.ts
├── controllers/profile.controller.ts
├── routes/auth.routes.ts
├── middleware/auth.middleware.ts
└── types/express.d.ts
```

Tested endpoints:

| Method | Endpoint           | Purpose                |
| ------ | ------------------ | ---------------------- |
| POST   | /api/auth/register | Register user          |
| POST   | /api/auth/login    | Login                  |
| GET    | /api/auth/me       | Get authenticated user |
| GET    | /api/auth/profile  | Get profile            |
| PUT    | /api/auth/profile  | Update profile         |

All these endpoints have returned successful responses during development.

## M2. Dataset Integration

**Status: Implemented and tested**

The project contains:

- 120 restaurants.
- 3,000 dishes.
- 40 sample user intents for future evaluation.

Dataset location:

```text
Twiggy/
├── Datasets/
│   ├── restaurants.json
│   ├── restaurants.csv
│   ├── dishes.json
│   ├── dishes.csv
│   ├── intents.json
│   └── README.md
```

Seeder implemented at:

```text
src/scripts/seed.ts
```

Successfully imported:

- 120 restaurants.
- 3,000 dishes.

Important dataset constraints:

- Preserve restaurant IDs R001–R120.
- Preserve dish IDs D0001–D3000.
- Each restaurant has 25 dishes.
- Restaurants with is_open = false must not accept orders.
- Dish dietary types are veg, egg and nonveg.
- Jain-friendly status must be respected.
- Allergen restrictions must be respected.

Do not unnecessarily change dataset IDs or field names because automated tests may depend on them.

## M3. Restaurant APIs

**Status: Implemented and tested**

Files:

```text
src/
├── models/restaurant.model.ts
├── services/restaurant.service.ts
├── controllers/restaurant.controller.ts
└── routes/restaurant.routes.ts
```

Implemented endpoints:

| Method | Endpoint                           | Purpose              |
| ------ | ---------------------------------- | -------------------- |
| GET    | /api/commerce/restaurants          | Get restaurants      |
| GET    | /api/commerce/restaurants/:id      | Get restaurant by ID |
| GET    | /api/commerce/restaurants/:id/menu | Get restaurant menu  |

Implemented filters:

- City.
- Cuisine.
- Open/closed status.
- Minimum rating.
- Price band.

Verified:

- 120 restaurants returned.
- 20 restaurants returned for Bengaluru.
- Restaurant R001 successfully fetched.
- Restaurant menu returned 25 dishes.

## M4. Dish Search and Filtering APIs

**Status: Implemented and tested**

Files:

```text
src/
├── models/dish.model.ts
├── services/dish.service.ts
├── controllers/dish.controller.ts
└── routes/dish.routes.ts
```

Implemented endpoint:

GET /api/commerce/dishes

Implemented filters:

- restaurant_id
- veg_type
- jain_friendly
- maxPrice
- minRating
- spice_level
- excludeAllergens

Example:

```http
GET /api/commerce/dishes?restaurant_id=R001&veg_type=veg&maxPrice=300&minRating=4&excludeAllergens=peanut
```

The endpoint has successfully returned HTTP 200 during testing.

---

# 3. Remaining Backend Development

Implement the following modules in the specified order.

## M5. Cart Management System

**Priority: Highest — Start Here**

Create a persistent cart system using MongoDB.

### Requirements

1. Every authenticated user should have their own cart.
2. A cart should contain multiple dishes.
3. Each cart item should store:
   - Dish ID.
   - Restaurant ID.
   - Dish name or reference.
   - Quantity.
   - Unit price.
   - Total item price.
4. Calculate subtotal automatically.
5. Update cart quantities.
6. Remove individual items.
7. Clear the entire cart.
8. Prevent invalid quantities.
9. Prevent adding unavailable dishes.
10. Prevent mixing dishes from different restaurants in one cart unless the product requirements explicitly support multi-restaurant orders.

### Files to create

```text
src/
├── models/cart.model.ts
├── validators/cart.validator.ts
├── services/cart.service.ts
├── controllers/cart.controller.ts
└── routes/cart.routes.ts
```

### API Endpoints

| Method | Endpoint                          | Purpose         |
| ------ | --------------------------------- | --------------- |
| POST   | /api/commerce/cart/add            | Add dish        |
| GET    | /api/commerce/cart                | Get cart        |
| PUT    | /api/commerce/cart/update/:dishId | Update quantity |
| DELETE | /api/commerce/cart/remove/:dishId | Remove item     |
| DELETE | /api/commerce/cart/clear          | Clear cart      |

### Business Rules

- Only authenticated users can access their carts.
- Quantity must be a positive integer.
- Verify that the dish exists.
- Verify that its restaurant exists.
- Verify that the restaurant is open before adding or updating an orderable cart item.
- Recalculate prices using database values, never client-supplied prices.
- Enforce dietary and allergen restrictions before accepting an item.
- Never trust client-supplied subtotal or total values.

### Expected Cart Response

```json
{
  "success": true,
  "data": {
    "items": [
      {
        "dishId": "D0001",
        "restaurantId": "R001",
        "name": "Mysore Masala Dosa",
        "quantity": 2,
        "unitPrice": 343,
        "totalPrice": 686
      }
    ],
    "subtotal": 686
  }
}
```

---

## M6. Address Management

**Priority: High**

Currently, the user profile has an address field. Extend this into a proper address management system.

### Requirements

- Add multiple delivery addresses.
- Get all saved addresses.
- Update an address.
- Delete an address.
- Set a default address.
- Validate Indian PIN codes.
- Ensure users can only modify their own addresses.

### Suggested Address Structure

```typescript
{
  label: "Home",
  street: "123 MG Road",
  area: "Indiranagar",
  city: "Bengaluru",
  state: "Karnataka",
  pincode: "560038",
  isDefault: true
}
```

### Files

```text
src/
├── validators/address.validator.ts
├── services/address.service.ts
├── controllers/address.controller.ts
└── routes/address.routes.ts
```

### API Endpoints

| Method | Endpoint                            |
| ------ | ----------------------------------- |
| POST   | /api/commerce/addresses             |
| GET    | /api/commerce/addresses             |
| PUT    | /api/commerce/addresses/:id         |
| DELETE | /api/commerce/addresses/:id         |
| PATCH  | /api/commerce/addresses/:id/default |

---

## M7. Checkout and Order Management

**Priority: Critical**

This module converts a cart into a confirmed order.

### Requirements

1. User must be authenticated.
2. Cart must contain at least one item.
3. Verify every dish exists.
4. Verify restaurants are open.
5. Verify dietary and allergen restrictions.
6. Verify sufficient available stock if inventory is implemented.
7. Validate delivery address.
8. Recalculate all prices from the database.
9. Calculate delivery fee.
10. Calculate final order total.
11. Generate a unique order number.
12. Save the order in MongoDB.
13. Clear the cart only after successful order creation.
14. Prevent duplicate order submissions.

### Suggested Order Model

```typescript
{
  orderId: String,
  userId: ObjectId,
  restaurantId: String,

  items: [
    {
      dishId: String,
      name: String,
      quantity: Number,
      unitPrice: Number,
      totalPrice: Number
    }
  ],

  deliveryAddress: {
    street: String,
    area: String,
    city: String,
    state: String,
    pincode: String
  },

  subtotal: Number,
  deliveryFee: Number,
  tax: Number,
  totalAmount: Number,

  paymentStatus: String,
  orderStatus: String,

  createdAt: Date,
  updatedAt: Date
}
```

### Order Statuses

```text
PLACED
CONFIRMED
PREPARING
READY_FOR_PICKUP
OUT_FOR_DELIVERY
DELIVERED
CANCELLED
```

### Payment Statuses

```text
PENDING
PAID
FAILED
REFUNDED
```

### Files

```text
src/
├── models/order.model.ts
├── validators/order.validator.ts
├── services/order.service.ts
├── controllers/order.controller.ts
└── routes/order.routes.ts
```

### API Endpoints

| Method | Endpoint                             | Purpose            |
| ------ | ------------------------------------ | ------------------ |
| POST   | /api/commerce/orders/checkout        | Place order        |
| GET    | /api/commerce/orders                 | User order history |
| GET    | /api/commerce/orders/:orderId        | Order details      |
| PATCH  | /api/commerce/orders/:orderId/cancel | Cancel order       |
| GET    | /api/commerce/orders/:orderId/status | Track order status |

### Important

Use MongoDB transactions where appropriate for order creation and cart clearing. MongoDB Atlas must support transactions.

Do not mark an order as PAID merely because the checkout API was called. Payment confirmation must come from a trusted payment provider or a clearly defined development-only mock.

---

## M8. Delivery Fee and ETA Calculation

**Priority: High**

Implement delivery fee and estimated delivery time calculations.

### ETA Formula

```text
Estimated Delivery Time =
Dish Preparation Time + Estimated Travel Time
```

For multiple dishes, use an appropriate preparation-time policy, such as the maximum preparation time among the selected dishes, rather than blindly summing every preparation time.

### Requirements

- Use restaurant latitude and longitude.
- Use delivery address location coordinates when available.
- Calculate geographical distance using the Haversine formula.
- Estimate travel time using a configurable average speed.
- Add preparation time.
- Calculate delivery fees based on configurable rules.
- Return ETA in the order response.

### Suggested Files

```text
src/
├── services/delivery.service.ts
├── utils/distance.ts
└── config/delivery.ts
```

Do not claim precise road travel times using straight-line distance. Clearly identify the initial ETA as an estimate.

---

## M9. Payment Integration

**Priority: High**

Implement payment processing after the order lifecycle is working.

### Requirements

- Create payment intent/order.
- Support payment initiation.
- Verify payment status.
- Handle failed transactions.
- Handle duplicate payment callbacks.
- Support refunds for eligible cancelled orders.
- Never store card numbers, CVVs or sensitive payment credentials.

### Suggested Provider

Razorpay for the Indian payment ecosystem.

### Suggested Files

```text
src/
├── models/payment.model.ts
├── services/payment.service.ts
├── controllers/payment.controller.ts
├── routes/payment.routes.ts
└── validators/payment.validator.ts
```

### API Endpoints

| Method | Endpoint                 |
| ------ | ------------------------ |
| POST   | /api/payments/create     |
| POST   | /api/payments/verify     |
| POST   | /api/payments/webhook    |
| GET    | /api/payments/:paymentId |

Webhook signature verification is mandatory.

Use test mode until the complete payment lifecycle is verified.

---

## M10. Order History and User Activity

**Priority: Medium**

Implement:

- User order history.
- Pagination.
- Filter orders by status.
- Filter orders by date.
- Retrieve previous orders.
- Reorder functionality.
- User-specific order statistics.

Suggested endpoints:

```http
GET /api/commerce/orders?page=1&limit=10
GET /api/commerce/orders?status=DELIVERED
POST /api/commerce/orders/:orderId/reorder
```

Reordering must revalidate current prices, restaurant availability, dish availability and dietary constraints.

---

## M11. Reviews and Ratings

**Priority: Medium**

Allow users to review restaurants and dishes.

### Requirements

- Only users with eligible completed orders can review.
- One review per eligible order item or restaurant, according to the review policy.
- Rating must be between 1 and 5.
- Review text should have length limits.
- Users can edit or delete their own reviews.
- Update aggregate ratings safely.

### Suggested Model

```typescript
{
  userId: ObjectId,
  orderId: ObjectId,
  restaurantId: String,
  dishId: String,
  rating: Number,
  comment: String,
  createdAt: Date
}
```

### Endpoints

```http
POST /api/commerce/reviews
GET /api/commerce/restaurants/:id/reviews
GET /api/commerce/dishes/:id/reviews
PUT /api/commerce/reviews/:id
DELETE /api/commerce/reviews/:id
```

---

## M12. Notifications

**Priority: Medium**

Implement basic order notifications.

Possible notification types:

- Order placed.
- Order confirmed.
- Food preparation started.
- Order ready.
- Order out for delivery.
- Order delivered.
- Order cancelled.
- Payment failed.

Start with database-backed notifications and a REST API. Real-time notifications can be added using Socket.IO later.

Suggested files:

```text
src/
├── models/notification.model.ts
├── services/notification.service.ts
├── controllers/notification.controller.ts
└── routes/notification.routes.ts
```

---

## M13. Group Ordering

**Priority: Medium — Bonus Feature**

Implement collaborative ordering.

### Requirements

- Create a group cart.
- Generate a unique invitation code.
- Allow other authenticated users to join.
- Allow members to add and remove their own items.
- Maintain individual item ownership.
- Allow the group owner to finalize the cart.
- Prevent unauthorized modifications.
- Validate all items before checkout.
- Define how payment and order ownership work.

Suggested model:

```typescript
{
  groupId: String,
  ownerId: ObjectId,
  inviteCode: String,
  restaurantId: String,
  members: [ObjectId],
  items: [],
  status: "OPEN"
}
```

Suggested statuses:

```text
OPEN
LOCKED
CHECKED_OUT
CANCELLED
```

---

## M14. Smart Recommendation Data API

**Priority: Medium — Bonus Feature**

Implement conventional backend APIs to support food recommendations.

This phase does not include AI.

Requirements:

- Retrieve user's dietary preferences.
- Retrieve allergen restrictions.
- Retrieve past orders.
- Retrieve frequently ordered dishes.
- Filter dishes by budget.
- Filter dishes by cuisine.
- Filter dishes by restaurant availability.
- Retrieve popular dishes.
- Retrieve top-rated dishes.

Suggested endpoints:

```http
GET /api/commerce/recommendations/popular
GET /api/commerce/recommendations/personalized
GET /api/commerce/recommendations/trending
```

For now, use deterministic filtering and ranking based on preferences, ratings and ordering history.

---

# 4. Production-Grade Improvements

After the functional modules are complete, perform a dedicated hardening phase.

## A. Validation

- Use Zod schemas for every incoming request.
- Validate query parameters.
- Validate route parameters.
- Validate request bodies.
- Reject malformed ObjectIds and custom IDs.
- Validate numeric ranges.
- Validate enums.
- Reject invalid quantities.
- Normalize email and allergen values consistently.

## B. Authentication and Authorization

- Secure password handling.
- Verify JWT expiration.
- Add role-based access control if admin features are introduced.
- Prevent users from accessing another user's cart, orders or addresses.
- Add rate limiting to authentication routes.
- Avoid exposing password hashes or private fields.
- Use appropriate token expiration and refresh-token strategy if required.

## C. Error Handling

Create centralized error-handling middleware.

Suggested structure:

```text
src/
├── middleware/
│   ├── auth.middleware.ts
│   ├── error.middleware.ts
│   └── notFound.middleware.ts
└── utils/
    ├── ApiError.ts
    └── ApiResponse.ts
```

Use consistent response structures.

Success:

```json
{
  "success": true,
  "message": "Operation successful",
  "data": {}
}
```

Failure:

```json
{
  "success": false,
  "message": "Something went wrong",
  "errors": []
}
```

Never expose stack traces or database internals in production responses.

## D. Database Improvements

- Verify all required indexes.
- Avoid unnecessary database queries.
- Use lean queries where suitable.
- Add pagination to list endpoints.
- Use transactions for multi-document critical operations.
- Handle duplicate key errors.
- Ensure referential integrity between users, restaurants, dishes, carts and orders.
- Add database connection error handling.
- Validate dataset records before seeding.

### Seeder Improvements

The existing seeder works, but before production:

- Validate all restaurant and dish fields.
- Validate IDs and references.
- Detect duplicate IDs.
- Validate numeric ranges.
- Validate every dish's restaurant reference.
- Fix invalid dataset records, including the observed D0013 spice_level value of 0.
- Make imports safe to rerun.
- Verify indexes in MongoDB.
- Ensure dataset synchronization never deletes user data.

## E. API Performance

- Implement pagination.
- Add query limits.
- Add database indexes.
- Avoid N+1 query patterns.
- Use appropriate projections.
- Add caching only where useful.
- Set request body size limits.

## F. Security

- Helmet configuration.
- CORS allowlist for production.
- Rate limiting.
- Request validation.
- No hardcoded secrets.
- Secure environment variables.
- Protection against mass assignment.
- Safe logging.
- Avoid trusting client-supplied prices, totals or ownership IDs.

---

# 5. Testing Strategy

Testing is mandatory. Do not consider a module complete just because the server starts.

## Unit Tests

Test:

- Authentication service.
- Cart calculations.
- Price calculations.
- Delivery fee calculations.
- ETA calculations.
- Order status transitions.
- Dietary filtering.
- Allergen exclusion.
- Review validation.

## Integration Tests

Test:

- Registration and login.
- Protected profile routes.
- Restaurant search.
- Dish filtering.
- Add to cart.
- Update cart.
- Remove from cart.
- Checkout.
- Order history.
- Payment verification.
- Cancellation.
- Review creation.

## Negative Tests

Test:

- Invalid JWT.
- Missing authentication.
- Invalid request body.
- Nonexistent restaurant.
- Nonexistent dish.
- Closed restaurant.
- Invalid quantity.
- Insufficient or unavailable inventory, if implemented.
- Allergen violation.
- Dietary violation.
- Invalid payment signature.
- Accessing another user's resources.
- Duplicate checkout submissions.

Use Jest or Vitest with Supertest, selecting a compatible setup for the existing TypeScript and ESM configuration.

---

# 6. Suggested Final Backend Folder Structure

Maintain the existing structure and extend it as follows:

```text
Backend/
│
├── src/
│   ├── config/
│   │   ├── database.ts
│   │   ├── env.ts
│   │   └── delivery.ts
│   │
│   ├── models/
│   │   ├── user.model.ts
│   │   ├── restaurant.model.ts
│   │   ├── dish.model.ts
│   │   ├── cart.model.ts
│   │   ├── order.model.ts
│   │   ├── payment.model.ts
│   │   ├── notification.model.ts
│   │   ├── review.model.ts
│   │   ├── group-order.model.ts
│   │   └── address.model.ts
│   │
│   ├── validators/
│   │   ├── auth.validator.ts
│   │   ├── cart.validator.ts
│   │   ├── order.validator.ts
│   │   ├── address.validator.ts
│   │   ├── payment.validator.ts
│   │   └── review.validator.ts
│   │
│   ├── services/
│   │   ├── auth.service.ts
│   │   ├── restaurant.service.ts
│   │   ├── dish.service.ts
│   │   ├── cart.service.ts
│   │   ├── order.service.ts
│   │   ├── payment.service.ts
│   │   ├── delivery.service.ts
│   │   ├── address.service.ts
│   │   ├── notification.service.ts
│   │   └── review.service.ts
│   │
│   ├── controllers/
│   ├── routes/
│   ├── middleware/
│   ├── types/
│   ├── utils/
│   ├── scripts/
│   │   └── seed.ts
│   │
│   ├── app.ts
│   └── server.ts
│
├── tests/
├── data/
├── .env
├── .env.example
├── .gitignore
├── package.json
├── tsconfig.json
└── README.md
```

This is a target structure, not a requirement to create every file immediately. Create files as their modules are implemented.

---

# 7. Implementation Order

Follow this exact sequence to avoid building dependent modules prematurely.

| Order | Module                         | Priority |
| ----- | ------------------------------ | -------- |
| 1     | Cart Management                | Critical |
| 2     | Address Management             | High     |
| 3     | Checkout & Orders              | Critical |
| 4     | Delivery Fee & ETA             | High     |
| 5     | Payment Integration            | High     |
| 6     | Order History                  | Medium   |
| 7     | Reviews & Ratings              | Medium   |
| 8     | Notifications                  | Medium   |
| 9     | Group Ordering                 | Bonus    |
| 10    | Smart Recommendation Data APIs | Bonus    |
| 11    | Production Hardening           | Critical |
| 12    | Complete Backend Testing       | Critical |

---

# 8. Instructions for Antigravity

Follow these development rules throughout the implementation.

1. First inspect the existing project and understand its structure.
2. Do not rewrite modules that are already implemented and tested.
3. Do not change existing API endpoints unnecessarily.
4. Do not change dataset IDs or field names.
5. Follow the existing Service → Controller → Routes architecture.
6. Use TypeScript throughout the backend.
7. Use Mongoose models for database operations.
8. Use Zod for request validation.
9. Protect user-specific routes with authentication middleware.
10. Never trust client-provided prices or totals.
11. Never bypass dietary or allergen restrictions.
12. Never allow ordering from a closed restaurant.
13. Write clean, maintainable and modular code.
14. Handle errors properly.
15. Add tests for every module.
16. Run `npm run build` after each module.
17. Do not introduce AI, MCP, LLM or agent-related dependencies during this phase.
18. Do not implement all modules in one large code change.
19. Complete one module, test it and verify it before moving to the next.
20. Explain important architectural decisions and report all modified files.

## Definition of Done

The conventional backend phase will be considered complete only when:

- All required APIs are implemented.
- All API routes are tested.
- Authentication and authorization work correctly.
- Cart and checkout workflows work end-to-end.
- Orders persist correctly.
- Payment lifecycle is verified in test mode.
- Dietary and allergen restrictions are enforced.
- Closed restaurants cannot accept orders.
- Database operations are safe and consistent.
- Error handling is centralized.
- Pagination and validation are implemented.
- Unit and integration tests pass.
- TypeScript production build succeeds.
- Environment configuration is documented.
- No secrets are committed to Git.

---

# 9. Immediate Next Task

**Start with M5 — Cart Management System.**

Before writing any code:

1. Inspect the existing User, Dish and Restaurant models.
2. Inspect authentication middleware.
3. Understand how `req.userId` is populated.
4. Design the Cart schema around the existing models.
5. Implement cart service.
6. Implement cart controller.
7. Implement cart routes.
8. Mount the routes in `app.ts`.
9. Protect all cart endpoints.
10. Test every cart operation.

Do not proceed to Address Management until Cart Management is implemented and tested successfully.

**Important:** This README covers conventional backend development only. AI, MCP, Genie, agent orchestration and AI evaluation are intentionally outside its scope.
