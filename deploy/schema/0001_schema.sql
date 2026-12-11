-- Generated from inspected source metadata; no source data.
PRAGMA foreign_keys=ON;
CREATE TABLE "app_accounts" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "profile_id" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "password_hash" TEXT NOT NULL,
  "role_code" TEXT NOT NULL DEFAULT 'USER',
  "is_active" INTEGER NOT NULL DEFAULT 1 CHECK ("is_active" IN (0,1)),
  "created_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "updated_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CONSTRAINT "app_accounts_role_code_check" CHECK ((role_code IN ('OWNER', 'ADMIN', 'MANAGER', 'OPERATOR', 'DRIVER', 'USER', 'VIEWER'))),
  CONSTRAINT "app_accounts_pkey" PRIMARY KEY (id),
  CONSTRAINT "app_accounts_profile_id_key" UNIQUE (profile_id),
  CONSTRAINT "app_accounts_phone_key" UNIQUE (phone),
  CONSTRAINT "app_accounts_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  CONSTRAINT "app_accounts_profile_id_fkey" FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE
);
CREATE TABLE "app_sessions" (
  "id" TEXT NOT NULL,
  "account_id" TEXT NOT NULL,
  "token_hash" TEXT NOT NULL,
  "created_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "expires_at" TEXT NOT NULL,
  "last_seen_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CONSTRAINT "app_sessions_pkey" PRIMARY KEY (id),
  CONSTRAINT "app_sessions_token_hash_key" UNIQUE (token_hash),
  CONSTRAINT "app_sessions_account_id_fkey" FOREIGN KEY (account_id) REFERENCES app_accounts(id) ON DELETE CASCADE
);
CREATE TABLE "asset_categories" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "asset_type" TEXT NOT NULL,
  "default_meter_unit" TEXT,
  "description" TEXT,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "is_active" INTEGER NOT NULL DEFAULT 1 CHECK ("is_active" IN (0,1)),
  "created_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "updated_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CONSTRAINT "asset_categories_asset_type_check" CHECK ((asset_type IN ('MACHINE', 'TRUCK', 'CAR', 'EQUIPMENT', 'OTHER'))),
  CONSTRAINT "asset_categories_default_meter_unit_check" CHECK (((default_meter_unit IS NULL) OR (default_meter_unit IN ('HOUR', 'KM')))),
  CONSTRAINT "asset_categories_pkey" PRIMARY KEY (id),
  CONSTRAINT "asset_categories_code_key" UNIQUE (code)
);
CREATE TABLE "assets" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "site_id" TEXT,
  "asset_type" TEXT NOT NULL DEFAULT 'OTHER',
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "plate_number" TEXT,
  "brand" TEXT,
  "model" TEXT,
  "year_of_manufacture" INTEGER,
  "fuel_type" TEXT,
  "current_meter" TEXT,
  "meter_unit" TEXT,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "metadata" TEXT NOT NULL DEFAULT '{}' CHECK ("metadata" IS NULL OR json_valid("metadata")),
  "created_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "updated_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "category_id" TEXT,
  CONSTRAINT "assets_asset_type_check" CHECK ((asset_type IN ('MACHINE', 'TRUCK', 'CAR', 'EQUIPMENT', 'OTHER'))),
  CONSTRAINT "assets_meter_unit_check" CHECK (((meter_unit IS NULL) OR (meter_unit IN ('HOUR', 'KM')))),
  CONSTRAINT "assets_status_check" CHECK ((status IN ('ACTIVE', 'MAINTENANCE', 'INACTIVE', 'DISPOSED'))),
  CONSTRAINT "assets_pkey" PRIMARY KEY (id),
  CONSTRAINT "assets_organization_id_code_key" UNIQUE (organization_id, code),
  CONSTRAINT "assets_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  CONSTRAINT "assets_site_id_fkey" FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE SET NULL,
  CONSTRAINT "assets_category_id_fkey" FOREIGN KEY (category_id) REFERENCES asset_categories(id)
);
CREATE TABLE "attachments" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "module_code" TEXT NOT NULL,
  "entity_type" TEXT NOT NULL,
  "entity_id" TEXT NOT NULL,
  "storage_bucket" TEXT DEFAULT 'nghi-son-files',
  "storage_path" TEXT,
  "file_name" TEXT,
  "mime_type" TEXT,
  "file_size" INTEGER,
  "captured_at" TEXT,
  "latitude" TEXT,
  "longitude" TEXT,
  "uploaded_by" TEXT,
  "created_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "storage_provider" TEXT NOT NULL DEFAULT 'SUPABASE',
  "drive_file_id" TEXT,
  "drive_url" TEXT,
  "drive_folder_id" TEXT,
  "upload_status" TEXT NOT NULL DEFAULT 'UPLOADED',
  "client_file_id" TEXT,
  "checksum" TEXT,
  CONSTRAINT "attachments_pkey" PRIMARY KEY (id),
  CONSTRAINT "attachments_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  CONSTRAINT "attachments_uploaded_by_fkey" FOREIGN KEY (uploaded_by) REFERENCES profiles(id) ON DELETE SET NULL,
  CONSTRAINT "attachments_storage_provider_check" CHECK ((storage_provider IN ('SUPABASE', 'GOOGLE_DRIVE','R2'))),
  CONSTRAINT "attachments_upload_status_check" CHECK ((upload_status IN ('PENDING', 'UPLOADING', 'UPLOADED', 'ERROR')))
);
CREATE TABLE "attendance_logs" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "site_id" TEXT,
  "profile_id" TEXT NOT NULL,
  "event_type" TEXT NOT NULL,
  "event_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "latitude" TEXT,
  "longitude" TEXT,
  "accuracy_m" TEXT,
  "device_id" TEXT,
  "note" TEXT,
  "status" TEXT NOT NULL DEFAULT 'RECORDED',
  "approver_profile_id" TEXT,
  "approved_at" TEXT,
  "created_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CONSTRAINT "attendance_logs_event_type_check" CHECK ((event_type IN ('CHECK_IN', 'CHECK_OUT', 'EXPLANATION'))),
  CONSTRAINT "attendance_logs_status_check" CHECK ((status IN ('RECORDED', 'PENDING', 'APPROVED', 'REJECTED'))),
  CONSTRAINT "attendance_logs_pkey" PRIMARY KEY (id),
  CONSTRAINT "attendance_logs_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  CONSTRAINT "attendance_logs_site_id_fkey" FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE SET NULL,
  CONSTRAINT "attendance_logs_profile_id_fkey" FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE,
  CONSTRAINT "attendance_logs_approver_profile_id_fkey" FOREIGN KEY (approver_profile_id) REFERENCES profiles(id) ON DELETE SET NULL
);
CREATE TABLE "fuel_logs" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "site_id" TEXT,
  "asset_id" TEXT NOT NULL,
  "operation_session_id" TEXT,
  "operator_profile_id" TEXT,
  "fueled_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "quantity_liters" TEXT NOT NULL,
  "meter_value" TEXT NOT NULL,
  "supplier" TEXT,
  "unit_price" TEXT,
  "total_amount" TEXT,
  "note" TEXT,
  "created_by" TEXT,
  "created_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "updated_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "client_transaction_id" TEXT,
  "latitude" REAL,
  "longitude" REAL,
  "gps_status" TEXT NOT NULL DEFAULT 'UNKNOWN',
  CONSTRAINT "fuel_logs_quantity_liters_check" CHECK ((CAST("quantity_liters" AS NUMERIC) > (0))),
  CONSTRAINT "fuel_logs_pkey" PRIMARY KEY (id),
  CONSTRAINT "fuel_logs_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  CONSTRAINT "fuel_logs_site_id_fkey" FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE SET NULL,
  CONSTRAINT "fuel_logs_asset_id_fkey" FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE RESTRICT,
  CONSTRAINT "fuel_logs_operation_session_id_fkey" FOREIGN KEY (operation_session_id) REFERENCES operation_sessions(id) ON DELETE SET NULL,
  CONSTRAINT "fuel_logs_operator_profile_id_fkey" FOREIGN KEY (operator_profile_id) REFERENCES profiles(id) ON DELETE SET NULL,
  CONSTRAINT "fuel_logs_created_by_fkey" FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL,
  CONSTRAINT "fuel_logs_quantity_positive" CHECK ((CAST("quantity_liters" AS NUMERIC) > (0)))
);
CREATE TABLE "maintenance_logs" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "site_id" TEXT,
  "asset_id" TEXT NOT NULL,
  "reported_by" TEXT,
  "reported_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "maintenance_type" TEXT NOT NULL DEFAULT 'REPAIR',
  "description" TEXT NOT NULL,
  "quotation_amount" TEXT,
  "actual_amount" TEXT,
  "vendor" TEXT,
  "started_at" TEXT,
  "completed_at" TEXT,
  "status" TEXT NOT NULL DEFAULT 'REPORTED',
  "approver_profile_id" TEXT,
  "approved_at" TEXT,
  "note" TEXT,
  "created_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "updated_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "severity" TEXT,
  "metadata" TEXT NOT NULL DEFAULT '{}' CHECK ("metadata" IS NULL OR json_valid("metadata")),
  "client_transaction_id" TEXT,
  CONSTRAINT "maintenance_logs_maintenance_type_check" CHECK ((maintenance_type IN ('INCIDENT', 'REPAIR', 'MAINTENANCE', 'GREASING', 'INSPECTION'))),
  CONSTRAINT "maintenance_logs_status_check" CHECK ((status IN ('REPORTED', 'APPROVED', 'IN_PROGRESS', 'COMPLETED', 'REJECTED', 'CANCELLED'))),
  CONSTRAINT "maintenance_logs_pkey" PRIMARY KEY (id),
  CONSTRAINT "maintenance_logs_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  CONSTRAINT "maintenance_logs_site_id_fkey" FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE SET NULL,
  CONSTRAINT "maintenance_logs_asset_id_fkey" FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE RESTRICT,
  CONSTRAINT "maintenance_logs_reported_by_fkey" FOREIGN KEY (reported_by) REFERENCES profiles(id) ON DELETE SET NULL,
  CONSTRAINT "maintenance_logs_approver_profile_id_fkey" FOREIGN KEY (approver_profile_id) REFERENCES profiles(id) ON DELETE SET NULL,
  CONSTRAINT "maintenance_logs_simple_status" CHECK ((status IN ('REPORTED', 'COMPLETED', 'CANCELLED')))
);
CREATE TABLE "module_access" (
  "id" TEXT NOT NULL,
  "membership_id" TEXT NOT NULL,
  "module_id" TEXT NOT NULL,
  "can_view" INTEGER NOT NULL DEFAULT 1 CHECK ("can_view" IN (0,1)),
  "can_create" INTEGER NOT NULL DEFAULT 0 CHECK ("can_create" IN (0,1)),
  "can_update" INTEGER NOT NULL DEFAULT 0 CHECK ("can_update" IN (0,1)),
  "can_approve" INTEGER NOT NULL DEFAULT 0 CHECK ("can_approve" IN (0,1)),
  "can_admin" INTEGER NOT NULL DEFAULT 0 CHECK ("can_admin" IN (0,1)),
  "created_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CONSTRAINT "module_access_pkey" PRIMARY KEY (id),
  CONSTRAINT "module_access_membership_id_module_id_key" UNIQUE (membership_id, module_id),
  CONSTRAINT "module_access_membership_id_fkey" FOREIGN KEY (membership_id) REFERENCES organization_memberships(id) ON DELETE CASCADE,
  CONSTRAINT "module_access_module_id_fkey" FOREIGN KEY (module_id) REFERENCES modules(id) ON DELETE CASCADE
);
CREATE TABLE "modules" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "is_active" INTEGER NOT NULL DEFAULT 1 CHECK ("is_active" IN (0,1)),
  "created_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CONSTRAINT "modules_pkey" PRIMARY KEY (id),
  CONSTRAINT "modules_code_key" UNIQUE (code)
);
CREATE TABLE "operating_context" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "profile_id" TEXT NOT NULL,
  "current_asset_id" TEXT,
  "current_route_id" TEXT,
  "current_trip_id" TEXT,
  "current_work_type_id" TEXT,
  "current_shift_id" TEXT,
  "updated_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CONSTRAINT "operating_context_pkey" PRIMARY KEY (id),
  CONSTRAINT "operating_context_organization_id_profile_id_key" UNIQUE (organization_id, profile_id),
  CONSTRAINT "operating_context_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  CONSTRAINT "operating_context_profile_id_fkey" FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE,
  CONSTRAINT "operating_context_current_asset_id_fkey" FOREIGN KEY (current_asset_id) REFERENCES assets(id),
  CONSTRAINT "operating_context_current_route_id_fkey" FOREIGN KEY (current_route_id) REFERENCES routes(id),
  CONSTRAINT "operating_context_current_trip_id_fkey" FOREIGN KEY (current_trip_id) REFERENCES transport_trips(id),
  CONSTRAINT "operating_context_current_work_type_id_fkey" FOREIGN KEY (current_work_type_id) REFERENCES work_types(id),
  CONSTRAINT "operating_context_current_shift_id_fkey" FOREIGN KEY (current_shift_id) REFERENCES operation_sessions(id)
);
CREATE TABLE "operation_sessions" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "site_id" TEXT,
  "asset_id" TEXT NOT NULL,
  "operator_profile_id" TEXT,
  "work_date" TEXT NOT NULL DEFAULT (date('now','+7 hours')),
  "started_at" TEXT NOT NULL,
  "ended_at" TEXT,
  "start_meter" TEXT,
  "end_meter" TEXT,
  "working_hours" TEXT,
  "work_content" TEXT,
  "location_note" TEXT,
  "start_latitude" TEXT,
  "start_longitude" TEXT,
  "end_latitude" TEXT,
  "end_longitude" TEXT,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "notes" TEXT,
  "created_by" TEXT,
  "created_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "updated_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "work_type_id" TEXT,
  "client_transaction_id" TEXT,
  CONSTRAINT "operation_sessions_status_check" CHECK ((status IN ('OPEN', 'COMPLETED', 'CANCELLED'))),
  CONSTRAINT "operation_sessions_check" CHECK (((ended_at IS NULL) OR (ended_at >= started_at))),
  CONSTRAINT "operation_sessions_check1" CHECK (((CAST("end_meter" AS NUMERIC) IS NULL) OR (CAST("start_meter" AS NUMERIC) IS NULL) OR (CAST("end_meter" AS NUMERIC) >= CAST("start_meter" AS NUMERIC)))),
  CONSTRAINT "operation_sessions_pkey" PRIMARY KEY (id),
  CONSTRAINT "operation_sessions_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  CONSTRAINT "operation_sessions_site_id_fkey" FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE SET NULL,
  CONSTRAINT "operation_sessions_asset_id_fkey" FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE RESTRICT,
  CONSTRAINT "operation_sessions_operator_profile_id_fkey" FOREIGN KEY (operator_profile_id) REFERENCES profiles(id) ON DELETE SET NULL,
  CONSTRAINT "operation_sessions_created_by_fkey" FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL,
  CONSTRAINT "operation_sessions_work_type_id_fkey" FOREIGN KEY (work_type_id) REFERENCES work_types(id),
  CONSTRAINT "operation_sessions_meter_order" CHECK (((CAST("end_meter" AS NUMERIC) IS NULL) OR (CAST("start_meter" AS NUMERIC) IS NULL) OR (CAST("end_meter" AS NUMERIC) >= CAST("start_meter" AS NUMERIC)))),
  CONSTRAINT "operation_sessions_start_meter_positive" CHECK (((CAST("start_meter" AS NUMERIC) IS NULL) OR (CAST("start_meter" AS NUMERIC) > (0))))
);
CREATE TABLE "organization_memberships" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "profile_id" TEXT NOT NULL,
  "role_code" TEXT NOT NULL DEFAULT 'USER',
  "is_active" INTEGER NOT NULL DEFAULT 1 CHECK ("is_active" IN (0,1)),
  "created_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CONSTRAINT "organization_memberships_role_code_check" CHECK ((role_code IN ('OWNER', 'ADMIN', 'MANAGER', 'OPERATOR', 'DRIVER', 'USER', 'VIEWER'))),
  CONSTRAINT "organization_memberships_pkey" PRIMARY KEY (id),
  CONSTRAINT "organization_memberships_organization_id_profile_id_key" UNIQUE (organization_id, profile_id),
  CONSTRAINT "organization_memberships_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  CONSTRAINT "organization_memberships_profile_id_fkey" FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE
);
CREATE TABLE "organizations" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "is_active" INTEGER NOT NULL DEFAULT 1 CHECK ("is_active" IN (0,1)),
  "created_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "updated_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CONSTRAINT "organizations_pkey" PRIMARY KEY (id),
  CONSTRAINT "organizations_code_key" UNIQUE (code)
);
CREATE TABLE "profiles" (
  "id" TEXT NOT NULL,
  "auth_user_id" TEXT,
  "employee_code" TEXT,
  "full_name" TEXT NOT NULL,
  "phone" TEXT,
  "email" TEXT,
  "job_title" TEXT,
  "is_active" INTEGER NOT NULL DEFAULT 1 CHECK ("is_active" IN (0,1)),
  "created_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "updated_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CONSTRAINT "profiles_pkey" PRIMARY KEY (id),
  CONSTRAINT "profiles_auth_user_id_key" UNIQUE (auth_user_id)
);
CREATE TABLE "routes" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "origin" TEXT NOT NULL,
  "destination" TEXT NOT NULL,
  "distance_km" TEXT,
  "default_cargo_type" TEXT,
  "is_active" INTEGER NOT NULL DEFAULT 1 CHECK ("is_active" IN (0,1)),
  "created_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "updated_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CONSTRAINT "routes_pkey" PRIMARY KEY (id),
  CONSTRAINT "routes_organization_id_code_key" UNIQUE (organization_id, code),
  CONSTRAINT "routes_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);
CREATE TABLE "sheet_sync_tokens" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "token_hash" TEXT NOT NULL,
  "is_active" INTEGER NOT NULL DEFAULT 1 CHECK ("is_active" IN (0,1)),
  "created_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "last_used_at" TEXT,
  CONSTRAINT "sheet_sync_tokens_pkey" PRIMARY KEY (id),
  CONSTRAINT "sheet_sync_tokens_name_key" UNIQUE (name),
  CONSTRAINT "sheet_sync_tokens_token_hash_key" UNIQUE (token_hash)
);
CREATE TABLE "sites" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "address" TEXT,
  "latitude" TEXT,
  "longitude" TEXT,
  "radius_m" INTEGER,
  "is_active" INTEGER NOT NULL DEFAULT 1 CHECK ("is_active" IN (0,1)),
  "created_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "updated_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CONSTRAINT "sites_pkey" PRIMARY KEY (id),
  CONSTRAINT "sites_organization_id_code_key" UNIQUE (organization_id, code),
  CONSTRAINT "sites_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);
CREATE TABLE "sync_events" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "profile_id" TEXT,
  "device_id" TEXT,
  "module_code" TEXT NOT NULL,
  "entity_type" TEXT NOT NULL,
  "entity_id" TEXT,
  "client_event_id" TEXT,
  "action" TEXT NOT NULL,
  "client_created_at" TEXT,
  "server_received_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "sync_status" TEXT NOT NULL DEFAULT 'RECEIVED',
  "payload_hash" TEXT,
  "error_message" TEXT,
  CONSTRAINT "sync_events_action_check" CHECK ((action IN ('CREATE', 'UPDATE', 'DELETE', 'UPLOAD'))),
  CONSTRAINT "sync_events_sync_status_check" CHECK ((sync_status IN ('RECEIVED', 'PROCESSED', 'CONFLICT', 'ERROR'))),
  CONSTRAINT "sync_events_pkey" PRIMARY KEY (id),
  CONSTRAINT "sync_events_device_id_client_event_id_key" UNIQUE (device_id, client_event_id),
  CONSTRAINT "sync_events_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  CONSTRAINT "sync_events_profile_id_fkey" FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE SET NULL
);
CREATE TABLE "transport_trips" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "site_id" TEXT,
  "vehicle_id" TEXT NOT NULL,
  "driver_profile_id" TEXT,
  "trip_date" TEXT NOT NULL DEFAULT (date('now','+7 hours')),
  "started_at" TEXT,
  "ended_at" TEXT,
  "origin" TEXT,
  "destination" TEXT,
  "cargo_type" TEXT,
  "quantity" TEXT,
  "quantity_unit" TEXT,
  "distance_km" TEXT,
  "odometer_start" TEXT,
  "odometer_end" TEXT,
  "status" TEXT NOT NULL DEFAULT 'PLANNED',
  "note" TEXT,
  "created_by" TEXT,
  "created_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "updated_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "route_id" TEXT,
  "client_transaction_id" TEXT,
  CONSTRAINT "transport_trips_status_check" CHECK ((status IN ('PLANNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'))),
  CONSTRAINT "transport_trips_pkey" PRIMARY KEY (id),
  CONSTRAINT "transport_trips_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  CONSTRAINT "transport_trips_site_id_fkey" FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE SET NULL,
  CONSTRAINT "transport_trips_vehicle_id_fkey" FOREIGN KEY (vehicle_id) REFERENCES assets(id) ON DELETE RESTRICT,
  CONSTRAINT "transport_trips_driver_profile_id_fkey" FOREIGN KEY (driver_profile_id) REFERENCES profiles(id) ON DELETE SET NULL,
  CONSTRAINT "transport_trips_created_by_fkey" FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL,
  CONSTRAINT "transport_trips_route_id_fkey" FOREIGN KEY (route_id) REFERENCES routes(id)
);
CREATE TABLE "trip_events" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "trip_id" TEXT NOT NULL,
  "profile_id" TEXT,
  "event_type" TEXT NOT NULL,
  "event_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "latitude" TEXT,
  "longitude" TEXT,
  "note" TEXT,
  "client_transaction_id" TEXT,
  "created_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CONSTRAINT "trip_events_event_type_check" CHECK ((event_type IN ('START', 'PAUSE', 'RESUME', 'COMPLETE', 'CANCEL'))),
  CONSTRAINT "trip_events_pkey" PRIMARY KEY (id),
  CONSTRAINT "trip_events_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  CONSTRAINT "trip_events_trip_id_fkey" FOREIGN KEY (trip_id) REFERENCES transport_trips(id) ON DELETE CASCADE,
  CONSTRAINT "trip_events_profile_id_fkey" FOREIGN KEY (profile_id) REFERENCES profiles(id)
);
CREATE TABLE "weighbridge_logs" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "site_id" TEXT,
  "vehicle_id" TEXT,
  "plate_number" TEXT NOT NULL,
  "cargo_type" TEXT,
  "customer_name" TEXT,
  "weighed_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "tare_weight" TEXT,
  "gross_weight" TEXT,
  "net_weight" TEXT,
  "ticket_no" TEXT,
  "recognition_source" TEXT,
  "confidence" TEXT,
  "status" TEXT NOT NULL DEFAULT 'RECORDED',
  "verified_by" TEXT,
  "note" TEXT,
  "created_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "updated_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CONSTRAINT "weighbridge_logs_status_check" CHECK ((status IN ('RECORDED', 'VERIFIED', 'ERROR', 'CANCELLED'))),
  CONSTRAINT "weighbridge_logs_pkey" PRIMARY KEY (id),
  CONSTRAINT "weighbridge_logs_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  CONSTRAINT "weighbridge_logs_site_id_fkey" FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE SET NULL,
  CONSTRAINT "weighbridge_logs_vehicle_id_fkey" FOREIGN KEY (vehicle_id) REFERENCES assets(id) ON DELETE SET NULL,
  CONSTRAINT "weighbridge_logs_verified_by_fkey" FOREIGN KEY (verified_by) REFERENCES profiles(id) ON DELETE SET NULL
);
CREATE TABLE "work_types" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "is_active" INTEGER NOT NULL DEFAULT 1 CHECK ("is_active" IN (0,1)),
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  "updated_at" TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  CONSTRAINT "work_types_pkey" PRIMARY KEY (id),
  CONSTRAINT "work_types_organization_id_code_key" UNIQUE (organization_id, code),
  CONSTRAINT "work_types_organization_id_fkey" FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
);
CREATE INDEX idx_memberships_org ON organization_memberships (organization_id);
CREATE INDEX idx_memberships_profile ON organization_memberships (profile_id);
CREATE INDEX idx_assets_org_type ON assets (organization_id, asset_type);
CREATE INDEX idx_assets_category_id ON assets (category_id);
CREATE UNIQUE INDEX uq_assets_org_code ON assets (organization_id, code);
CREATE INDEX idx_operation_sessions_asset_date ON operation_sessions (asset_id, work_date DESC);
CREATE INDEX idx_operation_sessions_org_date ON operation_sessions (organization_id, work_date DESC);
CREATE UNIQUE INDEX uq_operation_sessions_org_client_tx ON operation_sessions (organization_id, client_transaction_id) WHERE (client_transaction_id IS NOT NULL);
CREATE INDEX idx_operation_sessions_operator_status ON operation_sessions (operator_profile_id, status);
CREATE UNIQUE INDEX ux_operation_sessions_one_open_per_asset ON operation_sessions (asset_id) WHERE (status = 'OPEN');
CREATE INDEX idx_operation_sessions_active_operator ON operation_sessions (organization_id, operator_profile_id, status);
CREATE INDEX idx_operation_sessions_active_asset ON operation_sessions (organization_id, asset_id, status);
CREATE INDEX idx_attendance_profile_time ON attendance_logs (profile_id, event_at DESC);
CREATE INDEX idx_sync_events_device ON sync_events (device_id, server_received_at DESC);
CREATE UNIQUE INDEX uq_sync_events_org_client_event ON sync_events (organization_id, client_event_id) WHERE (client_event_id IS NOT NULL);
CREATE INDEX idx_weighbridge_plate_time ON weighbridge_logs (plate_number, weighed_at DESC);
CREATE INDEX idx_attachments_entity ON attachments (entity_type, entity_id);
CREATE UNIQUE INDEX attachments_client_file_id_uidx ON attachments (client_file_id) WHERE (client_file_id IS NOT NULL);
CREATE INDEX attachments_entity_idx ON attachments (entity_type, entity_id, created_at DESC);
CREATE INDEX attachments_drive_file_id_idx ON attachments (drive_file_id) WHERE (drive_file_id IS NOT NULL);
CREATE INDEX idx_app_sessions_account ON app_sessions (account_id);
CREATE INDEX idx_app_sessions_expiry ON app_sessions (expires_at);
CREATE INDEX idx_routes_org_active ON routes (organization_id, is_active);
CREATE INDEX idx_maintenance_asset_time ON maintenance_logs (asset_id, reported_at DESC);
CREATE UNIQUE INDEX uq_maintenance_logs_org_client_tx ON maintenance_logs (organization_id, client_transaction_id) WHERE (client_transaction_id IS NOT NULL);
CREATE INDEX idx_work_types_org_active ON work_types (organization_id, is_active);
CREATE UNIQUE INDEX uq_trip_events_org_client_tx ON trip_events (organization_id, client_transaction_id) WHERE (client_transaction_id IS NOT NULL);
CREATE INDEX idx_trip_events_trip_time ON trip_events (trip_id, event_at DESC);
CREATE INDEX idx_transport_vehicle_date ON transport_trips (vehicle_id, trip_date DESC);
CREATE UNIQUE INDEX uq_transport_trips_org_client_tx ON transport_trips (organization_id, client_transaction_id) WHERE (client_transaction_id IS NOT NULL);
CREATE INDEX idx_transport_trips_driver_status ON transport_trips (driver_profile_id, status);
CREATE UNIQUE INDEX ux_transport_trips_one_active_per_vehicle ON transport_trips (vehicle_id) WHERE (status = 'IN_PROGRESS');
CREATE INDEX idx_transport_trips_active_driver ON transport_trips (organization_id, driver_profile_id, status);
CREATE INDEX idx_fuel_logs_asset_time ON fuel_logs (asset_id, fueled_at DESC);
CREATE UNIQUE INDEX uq_fuel_logs_org_client_tx ON fuel_logs (organization_id, client_transaction_id) WHERE (client_transaction_id IS NOT NULL);
CREATE TRIGGER operation_sessions_active_asset BEFORE INSERT ON operation_sessions WHEN NOT EXISTS (SELECT 1 FROM assets a WHERE a.id=NEW.asset_id AND a.organization_id=NEW.organization_id AND a.status='ACTIVE') BEGIN SELECT RAISE(ABORT,'ASSET_NOT_ACTIVE'); END;
CREATE TRIGGER transport_trips_active_asset BEFORE INSERT ON transport_trips WHEN NOT EXISTS (SELECT 1 FROM assets a WHERE a.id=NEW.vehicle_id AND a.organization_id=NEW.organization_id AND a.status='ACTIVE') BEGIN SELECT RAISE(ABORT,'ASSET_NOT_ACTIVE'); END;
CREATE TRIGGER fuel_logs_active_asset BEFORE INSERT ON fuel_logs WHEN NOT EXISTS (SELECT 1 FROM assets a WHERE a.id=NEW.asset_id AND a.organization_id=NEW.organization_id AND a.status='ACTIVE') BEGIN SELECT RAISE(ABORT,'ASSET_NOT_ACTIVE'); END;
CREATE TRIGGER maintenance_logs_active_asset BEFORE INSERT ON maintenance_logs WHEN NOT EXISTS (SELECT 1 FROM assets a WHERE a.id=NEW.asset_id AND a.organization_id=NEW.organization_id AND a.status='ACTIVE') BEGIN SELECT RAISE(ABORT,'ASSET_NOT_ACTIVE'); END;
CREATE TABLE asset_plate_keys (asset_id TEXT PRIMARY KEY REFERENCES assets(id) ON DELETE CASCADE, organization_id TEXT NOT NULL REFERENCES organizations(id), normalized_plate TEXT NOT NULL, UNIQUE(organization_id,normalized_plate));
CREATE TRIGGER assets_plate_insert AFTER INSERT ON assets WHEN NEW.plate_number IS NOT NULL AND trim(NEW.plate_number)<>'' BEGIN INSERT INTO asset_plate_keys VALUES(NEW.id,NEW.organization_id,(WITH RECURSIVE chars(pos,ch) AS (SELECT 1,substr(NEW.plate_number,1,1) UNION ALL SELECT pos+1,substr(NEW.plate_number,pos+1,1) FROM chars WHERE pos<length(NEW.plate_number)) SELECT upper(coalesce(group_concat(ch,''),'')) FROM chars WHERE ch GLOB '[0-9A-Za-z]')); END;
CREATE TRIGGER assets_plate_update AFTER UPDATE OF plate_number,organization_id ON assets BEGIN DELETE FROM asset_plate_keys WHERE asset_id=NEW.id; INSERT INTO asset_plate_keys SELECT NEW.id,NEW.organization_id,(WITH RECURSIVE chars(pos,ch) AS (SELECT 1,substr(NEW.plate_number,1,1) UNION ALL SELECT pos+1,substr(NEW.plate_number,pos+1,1) FROM chars WHERE pos<length(NEW.plate_number)) SELECT upper(coalesce(group_concat(ch,''),'')) FROM chars WHERE ch GLOB '[0-9A-Za-z]') WHERE NEW.plate_number IS NOT NULL AND trim(NEW.plate_number)<>''; END;
CREATE TRIGGER organizations_updated_at AFTER UPDATE ON organizations WHEN NEW.updated_at=OLD.updated_at BEGIN UPDATE organizations SET updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=NEW.id; END;
CREATE TRIGGER sites_updated_at AFTER UPDATE ON sites WHEN NEW.updated_at=OLD.updated_at BEGIN UPDATE sites SET updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=NEW.id; END;
CREATE TRIGGER profiles_updated_at AFTER UPDATE ON profiles WHEN NEW.updated_at=OLD.updated_at BEGIN UPDATE profiles SET updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=NEW.id; END;
CREATE TRIGGER assets_updated_at AFTER UPDATE ON assets WHEN NEW.updated_at=OLD.updated_at BEGIN UPDATE assets SET updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=NEW.id; END;
CREATE TRIGGER operation_sessions_updated_at AFTER UPDATE ON operation_sessions WHEN NEW.updated_at=OLD.updated_at BEGIN UPDATE operation_sessions SET updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=NEW.id; END;
CREATE TRIGGER fuel_logs_updated_at AFTER UPDATE ON fuel_logs WHEN NEW.updated_at=OLD.updated_at BEGIN UPDATE fuel_logs SET updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=NEW.id; END;
CREATE TRIGGER maintenance_logs_updated_at AFTER UPDATE ON maintenance_logs WHEN NEW.updated_at=OLD.updated_at BEGIN UPDATE maintenance_logs SET updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=NEW.id; END;
CREATE TRIGGER transport_trips_updated_at AFTER UPDATE ON transport_trips WHEN NEW.updated_at=OLD.updated_at BEGIN UPDATE transport_trips SET updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=NEW.id; END;
CREATE TRIGGER weighbridge_logs_updated_at AFTER UPDATE ON weighbridge_logs WHEN NEW.updated_at=OLD.updated_at BEGIN UPDATE weighbridge_logs SET updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=NEW.id; END;
CREATE TRIGGER trip_events_active BEFORE INSERT ON trip_events WHEN NEW.event_type IN ('PAUSE','RESUME') AND NOT EXISTS(SELECT 1 FROM transport_trips t WHERE t.id=NEW.trip_id AND t.organization_id=NEW.organization_id AND t.status='IN_PROGRESS') BEGIN SELECT RAISE(ABORT,'TRIP_NOT_ACTIVE'); END;
CREATE TRIGGER context_active_asset BEFORE UPDATE OF current_asset_id ON operating_context WHEN NEW.current_asset_id IS NOT OLD.current_asset_id AND (EXISTS(SELECT 1 FROM transport_trips t WHERE t.organization_id=NEW.organization_id AND t.driver_profile_id=NEW.profile_id AND t.status='IN_PROGRESS' AND t.vehicle_id IS NOT NEW.current_asset_id) OR EXISTS(SELECT 1 FROM operation_sessions s WHERE s.organization_id=NEW.organization_id AND s.operator_profile_id=NEW.profile_id AND s.status='OPEN' AND s.asset_id IS NOT NEW.current_asset_id)) BEGIN SELECT RAISE(ABORT,'ACTIVE_WORK'); END;
CREATE UNIQUE INDEX d1_one_trip_per_driver ON transport_trips(organization_id,driver_profile_id) WHERE status='IN_PROGRESS';
CREATE UNIQUE INDEX d1_one_shift_per_operator ON operation_sessions(organization_id,operator_profile_id) WHERE status='OPEN';
CREATE TABLE login_attempts (key TEXT PRIMARY KEY, window_start INTEGER NOT NULL, attempts INTEGER NOT NULL);
CREATE TABLE request_receipts (account_id TEXT NOT NULL REFERENCES app_accounts(id), action TEXT NOT NULL, client_id TEXT NOT NULL, request_hash TEXT NOT NULL, response TEXT NOT NULL, PRIMARY KEY(account_id,action,client_id));
CREATE TABLE completion_claims (entity_id TEXT PRIMARY KEY, action TEXT NOT NULL);
CREATE TABLE pending_media (object_key TEXT PRIMARY KEY, organization_id TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
CREATE TABLE migration_control (id INTEGER PRIMARY KEY CHECK(id=1), environment TEXT NOT NULL CHECK(environment='staging'), data_kind TEXT NOT NULL CHECK(data_kind IN ('synthetic','approved-export')));
INSERT INTO migration_control VALUES (1,'staging','synthetic');
