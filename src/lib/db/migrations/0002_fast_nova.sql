ALTER TABLE "app_versions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "app_versions" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "projects" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "projects" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "records" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "records" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "usage_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "usage_events" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY "app_versions_user_isolation" ON "app_versions" AS PERMISSIVE FOR ALL TO public USING ("app_versions"."user_id" = current_setting('app.user_id', true)) WITH CHECK ("app_versions"."user_id" = current_setting('app.user_id', true));--> statement-breakpoint
CREATE POLICY "projects_user_isolation" ON "projects" AS PERMISSIVE FOR ALL TO public USING ("projects"."user_id" = current_setting('app.user_id', true)) WITH CHECK ("projects"."user_id" = current_setting('app.user_id', true));--> statement-breakpoint
CREATE POLICY "records_user_isolation" ON "records" AS PERMISSIVE FOR ALL TO public USING ("records"."user_id" = current_setting('app.user_id', true)) WITH CHECK ("records"."user_id" = current_setting('app.user_id', true));--> statement-breakpoint
CREATE POLICY "usage_events_user_isolation" ON "usage_events" AS PERMISSIVE FOR ALL TO public USING ("usage_events"."user_id" = current_setting('app.user_id', true)) WITH CHECK ("usage_events"."user_id" = current_setting('app.user_id', true));