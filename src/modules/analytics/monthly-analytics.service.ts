import { WasteRequest } from "../requests/request.model.js";
import { Payment } from "../payments/payment.model.js";

const TIME_ZONE = "Asia/Dhaka";

interface MonthlyCollection {
  _id: string;
  collectedWeight: number;
  collectedRequests: number;
}

interface MonthlyRevenue {
  _id: string;
  revenueMinor: number;
  paidRequests: number;
}

function getMonthWindow(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);

  const year = Number(
    parts.find(part => part.type === "year")?.value
  );

  const month = Number(
    parts.find(part => part.type === "month")?.value
  );

  const months = Array.from(
    { length: 12 },
    (_, index) => {
      const date = new Date(
        Date.UTC(year, month - 12 + index, 1)
      );

      return {
        month: date.toISOString().slice(0, 7),

        label: new Intl.DateTimeFormat("en-US", {
          month: "short",
          year: "numeric",
          timeZone: "UTC",
        }).format(date),
      };
    }
  );

  // Bangladesh uses UTC+06:00.
  const start = new Date(
    Date.UTC(year, month - 12, 1) -
    6 * 60 * 60 * 1000
  );

  const end = new Date(
    Date.UTC(year, month, 1) -
    6 * 60 * 60 * 1000
  );

  return { months, start, end };
}

export async function getMonthlyAnalytics() {
  const { months, start, end } =
    getMonthWindow();

  const [collections, payments] =
    await Promise.all([

      WasteRequest.aggregate<MonthlyCollection>([
        {
          $match: {
            collectedAt: {
              $gte: start,
              $lt: end,
            },
          },
        },
        {
          $project: {
            month: {
              $dateToString: {
                format: "%Y-%m",
                date: "$collectedAt",
                timezone: TIME_ZONE,
              },
            },

            weight: {
              $sum: "$items.actualWeight",
            },
          },
        },
        {
          $group: {
            _id: "$month",

            collectedWeight: {
              $sum: "$weight",
            },

            collectedRequests: {
              $sum: 1,
            },
          },
        },
        { $sort: { _id: 1 } },
      ]),

      Payment.aggregate<MonthlyRevenue>([
        {
          $match: {
            status: "PAID",
            currency: "bdt",

            paidAt: {
              $gte: start,
              $lt: end,
            },
          },
        },
        {
          $group: {
            _id: {
              month: {
                $dateToString: {
                  format: "%Y-%m",
                  date: "$paidAt",
                  timezone: TIME_ZONE,
                },
              },
              requestId: "$requestId",
            },

            amountMinor: {
              $sum: "$amountMinor",
            },
          },
        },
        {
          $group: {
            _id: "$_id.month",

            revenueMinor: {
              $sum: "$amountMinor",
            },

            paidRequests: {
              $sum: 1,
            },
          },
        },
        { $sort: { _id: 1 } },
      ]),

    ]);

  const collectionMap = new Map(
    collections.map(item => [item._id, item])
  );

  const paymentMap = new Map(
    payments.map(item => [item._id, item])
  );

  return {
    currency: "bdt",
    timezone: TIME_ZONE,

    period: {
      start: start.toISOString(),
      endExclusive: end.toISOString(),
    },

    months: months.map(item => {
      const collection =
        collectionMap.get(item.month);

      const payment =
        paymentMap.get(item.month);

      return {
        month: item.month,
        label: item.label,

        collectedWeight:
          collection?.collectedWeight ?? 0,

        collectedRequests:
          collection?.collectedRequests ?? 0,

        revenueMinor:
          payment?.revenueMinor ?? 0,

        paidRequests:
          payment?.paidRequests ?? 0,
      };
    }),
  };
}
