import type {
  CustomerRecord,
  PlaygroundPreset,
  ProductRecord,
} from "@/types/devshelf"

export const SAMPLE_CUSTOMERS: CustomerRecord[] = [
  {
    id: "cus_01J9K2M",
    name: "Elena Rostova",
    email: "elena@northstar.dev",
    company: "Northstar Labs",
    plan: "Enterprise",
    status: "active",
    createdAt: "2026-11-12",
  },
  {
    id: "cus_02H8P4Q",
    name: "Marcus Vance",
    email: "marcus@kinetic.io",
    company: "Kinetic Systems",
    plan: "Pro",
    status: "active",
    createdAt: "2026-11-21",
  },
  {
    id: "cus_03N7R1W",
    name: "Priya Nair",
    email: "priya@vervecloud.com",
    company: "Verve Cloud",
    plan: "Pro",
    status: "trial",
    createdAt: "2026-12-01",
  },
  {
    id: "cus_04L5T9X",
    name: "David Lindqvist",
    email: "david@fjordware.se",
    company: "Fjordware AB",
    plan: "Starter",
    status: "active",
    createdAt: "2026-12-05",
  },
  {
    id: "cus_05M3V6Z",
    name: "Sofia Alvarez",
    email: "sofia@atelier.co",
    company: "Atelier Digital",
    plan: "Starter",
    status: "inactive",
    createdAt: "2026-12-08",
  },
  {
    id: "cus_06B9W2Y",
    name: "Kenji Takahashi",
    email: "kenji@soratech.jp",
    company: "Sora Tech",
    plan: "Enterprise",
    status: "active",
    createdAt: "2026-12-11",
  },
]

export const SAMPLE_PRODUCTS: ProductRecord[] = [
  {
    id: "prod_01A8C",
    sku: "DS-KEY-001",
    name: "Mechanical Tactile Keyboard",
    category: "Hardware",
    price: 169.0,
    stock: 42,
    status: "in_stock",
  },
  {
    id: "prod_02B4D",
    sku: "DS-MON-014",
    name: "27-inch 4K Reference Display",
    category: "Monitors",
    price: 549.0,
    stock: 7,
    status: "low_stock",
  },
  {
    id: "prod_03C9E",
    sku: "DS-DOC-008",
    name: "Thunderbolt 4 Pro Dock",
    category: "Accessories",
    price: 229.0,
    stock: 28,
    status: "in_stock",
  },
  {
    id: "prod_04D2F",
    sku: "DS-AUD-003",
    name: "Studio Noise-Canceling Headset",
    category: "Audio",
    price: 299.0,
    stock: 0,
    status: "out_of_stock",
  },
  {
    id: "prod_05E7G",
    sku: "DS-CAM-011",
    name: "4K Desk Webcam",
    category: "Video",
    price: 149.0,
    stock: 19,
    status: "in_stock",
  },
  {
    id: "prod_06F1H",
    sku: "DS-STD-005",
    name: "Anodized Aluminum Laptop Stand",
    category: "Accessories",
    price: 79.0,
    stock: 5,
    status: "low_stock",
  },
]

export const PLAYGROUND_PRESETS: PlaygroundPreset[] = [
  {
    id: "get-customers",
    label: "List Customers",
    method: "GET",
    endpoint: "/api/v1/customers?limit=2",
    requestBody: "",
    statusCode: 200,
    statusText: "OK",
    responseTimeMs: 38,
    responseBody: JSON.stringify(
      {
        data: [
          {
            id: "cus_01J9K2M",
            name: "Elena Rostova",
            email: "elena@northstar.dev",
            plan: "Enterprise",
            status: "active",
          },
          {
            id: "cus_02H8P4Q",
            name: "Marcus Vance",
            email: "marcus@kinetic.io",
            plan: "Pro",
            status: "active",
          },
        ],
        meta: {
          total: 6,
          limit: 2,
          offset: 0,
        },
      },
      null,
      2
    ),
  },
  {
    id: "post-customer",
    label: "Create Customer",
    method: "POST",
    endpoint: "/api/v1/customers",
    requestBody: JSON.stringify(
      {
        name: "Aiden Mercer",
        email: "aiden@mercerlabs.io",
        company: "Mercer Labs",
        plan: "Pro",
      },
      null,
      2
    ),
    statusCode: 201,
    statusText: "Created",
    responseTimeMs: 64,
    responseBody: JSON.stringify(
      {
        id: "cus_07Z1X8P",
        name: "Aiden Mercer",
        email: "aiden@mercerlabs.io",
        company: "Mercer Labs",
        plan: "Pro",
        status: "active",
        createdAt: "2026-12-13T13:04:00Z",
      },
      null,
      2
    ),
  },
  {
    id: "get-products",
    label: "List Products",
    method: "GET",
    endpoint: "/api/v1/products?category=Hardware",
    requestBody: "",
    statusCode: 200,
    statusText: "OK",
    responseTimeMs: 29,
    responseBody: JSON.stringify(
      {
        data: [
          {
            id: "prod_01A8C",
            sku: "DS-KEY-001",
            name: "Mechanical Tactile Keyboard",
            price: 169.0,
            stock: 42,
            status: "in_stock",
          },
        ],
        meta: {
          total: 1,
        },
      },
      null,
      2
    ),
  },
  {
    id: "patch-order",
    label: "Update Order Status",
    method: "PATCH",
    endpoint: "/api/v1/orders/ord_104",
    requestBody: JSON.stringify(
      {
        status: "shipped",
        trackingNumber: "TRK-8841209",
      },
      null,
      2
    ),
    statusCode: 200,
    statusText: "OK",
    responseTimeMs: 51,
    responseBody: JSON.stringify(
      {
        id: "ord_104",
        status: "shipped",
        trackingNumber: "TRK-8841209",
        updatedAt: "2026-12-13T13:05:12Z",
      },
      null,
      2
    ),
  },
  {
    id: "delete-customer",
    label: "Delete Customer",
    method: "DELETE",
    endpoint: "/api/v1/customers/cus_05M3V6Z",
    requestBody: "",
    statusCode: 204,
    statusText: "No Content",
    responseTimeMs: 33,
    responseBody: "",
  },
]
