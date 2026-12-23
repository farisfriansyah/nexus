import type { LegacyLayout } from "@/config/layouts/legacy";

const col = (widgetId: string) => ({ id: widgetId, widgetId });

export const logistikSlides: LegacyLayout = {
  tab: "logistik",
  slides: [
    { id: "logistik-p1", title: "Order Fulfillment (YtD)", rows: [{ id: "p1", height: 1, columns: [col("logistik.order-fulfillment")] }] },
    { id: "logistik-p2", title: "Cumulative Delivery (YoY)", rows: [{ id: "p2", height: 1, columns: [col("logistik.cumulative-delivery-yoy")] }] },
    { id: "logistik-p3", title: "5-Year Overview & Product Base", rows: [{ id: "p3", height: 1, columns: [col("logistik.five-year-delivery"), col("logistik.product-base-delivery")] }] },
    { id: "logistik-p4", title: "Top 10 Finished Goods", rows: [{ id: "p4", height: 1, columns: [col("logistik.top10-fg-delivery")] }] },
    { id: "logistik-p5", title: "%OTD per Segmen", rows: [{ id: "p5", height: 1, columns: [col("logistik.otd")] }] },
    { id: "logistik-p6", title: "Delivery Efficiency", rows: [{ id: "p6", height: 2, columns: [col("logistik.eff-output-whse-a")] }, { id: "p6b", height: 2, columns: [col("logistik.eff-output-delivery")] }, { id: "p6c", height: 2, columns: [col("logistik.eff-bbm")] }] },
    { id: "logistik-p7", title: "%Whse A Utilization", rows: [{ id: "p7", height: 1, columns: [col("logistik.whse-a-util-total"), col("logistik.whse-a-util-ma1"), col("logistik.whse-a-util-ma4"), col("logistik.whse-a-util-table")] }] },
    { id: "logistik-p8", title: "Inventory Days — FG & WIP", rows: [{ id: "p8", height: 1, columns: [col("logistik.inv-days-fg"), col("logistik.inv-days-wip-j")] }] },
    { id: "logistik-p9", title: "Inventory Days — Material & Packaging", rows: [{ id: "p9", height: 1, columns: [col("logistik.inv-days-material"), col("logistik.inv-days-packaging")] }] },
    { id: "logistik-p10", title: "Inventory Days — Sparepart (Whse G)", rows: [{ id: "p10", height: 1, columns: [col("logistik.inv-days-sparepart-g")] }] },
    { id: "logistik-p11", title: "Stock Opname — Whse A & J-WIP", rows: [{ id: "p11", height: 1, columns: [col("logistik.opname-whse-a"), col("logistik.opname-whse-j-wip")] }] },
    { id: "logistik-p12", title: "Stock Opname — Whse B", rows: [{ id: "p12", height: 1, columns: [col("logistik.opname-whse-b-material"), col("logistik.opname-whse-b-packaging")] }] },
    { id: "logistik-p13", title: "Stock Opname — B-½ Jadi & A-Promosi", rows: [{ id: "p13", height: 1, columns: [col("logistik.opname-whse-b-half-finished"), col("logistik.opname-whse-a-promosi")] }] },
    { id: "logistik-p14", title: "Stock Opname — C-Reject & D-Drum/Peti", rows: [{ id: "p14", height: 1, columns: [col("logistik.opname-whse-c-reject"), col("logistik.opname-whse-d-drum-peti")] }] },
    { id: "logistik-p15", title: "Stock Opname — E-Eceran & G-Teknik", rows: [{ id: "p15", height: 1, columns: [col("logistik.opname-whse-e-eceran"), col("logistik.opname-whse-g-teknik")] }] },
    { id: "logistik-p16", title: "Stock Opname — I-Oli & Solar", rows: [{ id: "p16", height: 1, columns: [col("logistik.opname-whse-i-oli-solar")] }] },
    { id: "logistik-p17", title: "DDS — Blek & Dus", rows: [{ id: "p17", height: 1, columns: [col("logistik.dds-blek"), col("logistik.dds-dus")] }] },
    { id: "logistik-p18", title: "DDS — Drum Paper & Drum Seng", rows: [{ id: "p18", height: 1, columns: [col("logistik.dds-drum-paper"), col("logistik.dds-drum-seng")] }] },
    { id: "logistik-p19", title: "Dead Stock — Whse A & B", rows: [{ id: "p19", height: 1, columns: [col("logistik.deadstock-whse-a"), col("logistik.deadstock-whse-b")] }] },
    { id: "logistik-p20", title: "Dead Stock — Whse C & E", rows: [{ id: "p20", height: 1, columns: [col("logistik.deadstock-whse-c"), col("logistik.deadstock-whse-e")] }] },
    { id: "logistik-p21", title: "Dead Stock — Whse G", rows: [{ id: "p21", height: 1, columns: [col("logistik.deadstock-whse-g")] }] },
    { id: "logistik-p22", title: "OOS Alert (bahan kritis)", rows: [{ id: "p22", height: 1, columns: [col("logistik.oos-alert")] }] },
    { id: "logistik-p23", title: "Planning Accuracy", rows: [{ id: "p23", height: 1, columns: [col("logistik.planning-accuracy"), col("logistik.schedule-disruption"), col("logistik.cancellation-issue")] }] },
    { id: "logistik-p24", title: "Forklift Utilization", rows: [{ id: "p24", height: 1, columns: [col("logistik.forklift-utilization")] }] },
    { id: "logistik-p25", title: "Logistic Cost", rows: [{ id: "p25", height: 1, columns: [col("logistik.logistic-cost")] }] },
    { id: "logistik-p26", title: "Kecelakaan Kerja", rows: [{ id: "p26", height: 1, columns: [col("logistik.accident")] }] },
    { id: "logistik-p27", title: "Product Sales Trend", rows: [{ id: "p27", height: 1, columns: [col("logistik.product-sales-trend")] }] },
    { id: "logistik-p28", title: "Stock vs Order", rows: [{ id: "p28", height: 1, columns: [col("logistik.stock-vs-order")] }] },
    { id: "logistik-p29", title: "Delivery Tracking", rows: [{ id: "p29", height: 1, columns: [col("logistik.delivery-tracking")] }] }
  ]
};
