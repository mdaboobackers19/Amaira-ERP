# Amaira ERP — Frontend

Premium React frontend for the Amaira Clothing ERP system.

## Tech Stack
- **React 18** + **Vite** — fast dev server
- **Tailwind CSS** — utility-first styling with custom dark theme
- **React Router v6** — client-side routing
- **Axios** — API calls with JWT interceptor
- **Socket.io Client** — real-time updates
- **Recharts** — charts and analytics
- **React Hot Toast** — notifications
- **date-fns** — date formatting

---

## Setup

### 1. Install dependencies
```bash
cd amaira-erp-frontend
npm install
```

### 2. Ensure backend is running
```bash
# In backend folder
npm run dev
# → Starts at http://localhost:5000
```

### 3. Start frontend
```bash
npm run dev
# → Starts at http://localhost:3000
```

> The Vite proxy forwards `/api` → `http://localhost:5000` automatically.

---

## Project Structure
```
src/
├── components/
│   ├── layout/
│   │   └── AppLayout.jsx       ← Sidebar + Header shell
│   └── ui/
│       └── Modal.jsx           ← Reusable modal
├── context/
│   └── AuthContext.jsx         ← JWT + User + Branch state
├── pages/
│   ├── auth/LoginPage.jsx
│   ├── dashboard/DashboardPage.jsx
│   ├── sales/SalesPage.jsx
│   ├── sales/NewSalePage.jsx   ← POS-style sale creation
│   ├── products/ProductsPage.jsx
│   ├── stock/StockPage.jsx
│   ├── transfers/TransfersPage.jsx
│   ├── reports/ReportsPage.jsx
│   ├── gst/GSTPage.jsx
│   ├── expenses/ExpensesPage.jsx
│   ├── offers/OffersPage.jsx
│   └── users/UsersPage.jsx
├── services/
│   └── api.js                  ← All API endpoints
├── App.jsx                     ← Routes + Auth guards
├── main.jsx
└── index.css                   ← Tailwind + custom classes
```

---

## Authentication Flow
1. Login → `POST /api/auth/login` → returns `{ token, user: { branches[] } }`
2. Token stored in `localStorage`
3. Every request has `Authorization: Bearer <token>` header
4. Every request has `x-branch-id` header (active branch)
5. 401 response → auto redirect to `/login`

---

## Role-Based Access
| Role | Access |
|------|--------|
| OWNER | All pages + approve stock/transfers |
| CASHIER | Sales, Returns, Products (view) |
| INVENTORY | Stock, Variants, Transfers |
| WORKER | View only |

---

## Branch Permissions
| Permission | Access |
|---|---|
| FULL | Read + Write |
| VIEW_ONLY | Read only (GET) |
| STOCK_ONLY | Stock routes only |

---

## API Endpoints Mapped
| Module | Endpoint |
|--------|----------|
| Auth | `POST /api/auth/login` |
| Brands | `GET/POST /api/brands` |
| Categories | `GET/POST /api/categories` |
| Products | `POST /api/products/create` |
| Variants | `GET/POST /api/variants`, `/barcode/:code` |
| Sales | `GET /api/sales/list`, `POST /api/sales/create` |
| Stock | `POST /api/stock/create`, `/approve`, `/reject`, `GET /pending`, `/ledger` |
| Transfers | `POST /api/transfers/create`, `/approve` |
| Returns | `POST /api/returns/create` |
| Offers | `POST /api/offers/create`, `GET /performance` |
| Expenses | `GET/POST /api/expenses` |
| Reports | `GET /api/reports/report`, `/profit`, `/product-analytics`, `/dead-stock` |
| GST | `GET /api/gst/report`, `/reports/gst-summary` |
| Dashboard | `GET /api/branch-dashboard/dashboard` |

---

## Build for Production
```bash
npm run build
# Output in /dist folder
```
