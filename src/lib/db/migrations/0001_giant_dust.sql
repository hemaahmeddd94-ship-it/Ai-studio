CREATE TABLE "daily_budgets" (
	"day" date PRIMARY KEY NOT NULL,
	"reserved_cost_usd" numeric(12, 6) DEFAULT '0' NOT NULL
);
