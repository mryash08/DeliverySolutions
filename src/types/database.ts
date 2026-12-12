export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      allocation_events: {
        Row: {
          actor_company_name: string | null;
          actor_id: string | null;
          actor_name: string | null;
          allocation_id: string;
          created_at: string;
          event: string;
          from_status: Database["public"]["Enums"]["allocation_status"] | null;
          id: string;
          order_id: string;
          pieces: number | null;
          remarks: string | null;
          to_status: Database["public"]["Enums"]["allocation_status"] | null;
        };
        ComputedFields: never;
        Insert: {
          actor_company_name?: string | null;
          actor_id?: string | null;
          actor_name?: string | null;
          allocation_id: string;
          created_at?: string;
          event: string;
          from_status?: Database["public"]["Enums"]["allocation_status"] | null;
          id?: string;
          order_id: string;
          pieces?: number | null;
          remarks?: string | null;
          to_status?: Database["public"]["Enums"]["allocation_status"] | null;
        };
        Update: {
          actor_company_name?: string | null;
          actor_id?: string | null;
          actor_name?: string | null;
          allocation_id?: string;
          created_at?: string;
          event?: string;
          from_status?: Database["public"]["Enums"]["allocation_status"] | null;
          id?: string;
          order_id?: string;
          pieces?: number | null;
          remarks?: string | null;
          to_status?: Database["public"]["Enums"]["allocation_status"] | null;
        };
        Relationships: [
          {
            foreignKeyName: "allocation_events_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "user_profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "allocation_events_allocation_id_fkey";
            columns: ["allocation_id"];
            isOneToOne: false;
            referencedRelation: "allocation_overview";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "allocation_events_allocation_id_fkey";
            columns: ["allocation_id"];
            isOneToOne: false;
            referencedRelation: "supplier_allocations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "allocation_events_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "order_overview";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "allocation_events_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      attachments: {
        Row: {
          allocation_id: string | null;
          category: Database["public"]["Enums"]["attachment_category"];
          created_at: string;
          deleted_at: string | null;
          delivery_id: string | null;
          description: string | null;
          file_name: string;
          id: string;
          mime_type: string;
          order_id: string;
          order_item_id: string | null;
          pickup_batch_id: string | null;
          processing_detail_id: string | null;
          size_bytes: number;
          storage_bucket: string;
          storage_path: string;
          uploaded_by: string | null;
          uploaded_by_company_id: string | null;
          visible_to_suppliers: boolean;
        };
        ComputedFields: never;
        Insert: {
          allocation_id?: string | null;
          category?: Database["public"]["Enums"]["attachment_category"];
          created_at?: string;
          deleted_at?: string | null;
          delivery_id?: string | null;
          description?: string | null;
          file_name: string;
          id?: string;
          mime_type: string;
          order_id: string;
          order_item_id?: string | null;
          pickup_batch_id?: string | null;
          processing_detail_id?: string | null;
          size_bytes: number;
          storage_bucket?: string;
          storage_path: string;
          uploaded_by?: string | null;
          uploaded_by_company_id?: string | null;
          visible_to_suppliers?: boolean;
        };
        Update: {
          allocation_id?: string | null;
          category?: Database["public"]["Enums"]["attachment_category"];
          created_at?: string;
          deleted_at?: string | null;
          delivery_id?: string | null;
          description?: string | null;
          file_name?: string;
          id?: string;
          mime_type?: string;
          order_id?: string;
          order_item_id?: string | null;
          pickup_batch_id?: string | null;
          processing_detail_id?: string | null;
          size_bytes?: number;
          storage_bucket?: string;
          storage_path?: string;
          uploaded_by?: string | null;
          uploaded_by_company_id?: string | null;
          visible_to_suppliers?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "attachments_allocation_id_fkey";
            columns: ["allocation_id"];
            isOneToOne: false;
            referencedRelation: "allocation_overview";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attachments_allocation_id_fkey";
            columns: ["allocation_id"];
            isOneToOne: false;
            referencedRelation: "supplier_allocations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attachments_delivery_id_fkey";
            columns: ["delivery_id"];
            isOneToOne: false;
            referencedRelation: "deliveries";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attachments_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "order_overview";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attachments_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attachments_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: false;
            referencedRelation: "order_item_progress";
            referencedColumns: ["order_item_id"];
          },
          {
            foreignKeyName: "attachments_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: false;
            referencedRelation: "order_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attachments_pickup_batch_id_fkey";
            columns: ["pickup_batch_id"];
            isOneToOne: false;
            referencedRelation: "pickup_batches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attachments_processing_detail_id_fkey";
            columns: ["processing_detail_id"];
            isOneToOne: false;
            referencedRelation: "processing_details";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attachments_uploaded_by_company_id_fkey";
            columns: ["uploaded_by_company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attachments_uploaded_by_fkey";
            columns: ["uploaded_by"];
            isOneToOne: false;
            referencedRelation: "user_profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      audit_logs: {
        Row: {
          action: string;
          actor_company_id: string | null;
          actor_id: string | null;
          created_at: string;
          details: NonNullable<Json>;
          entity_id: string | null;
          entity_type: string;
          id: string;
          order_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_company_id?: string | null;
          actor_id?: string | null;
          created_at?: string;
          details?: NonNullable<Json>;
          entity_id?: string | null;
          entity_type: string;
          id?: string;
          order_id?: string | null;
        };
        Update: {
          action?: string;
          actor_company_id?: string | null;
          actor_id?: string | null;
          created_at?: string;
          details?: NonNullable<Json>;
          entity_id?: string | null;
          entity_type?: string;
          id?: string;
          order_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_company_id_fkey";
            columns: ["actor_company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "audit_logs_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "user_profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "audit_logs_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "order_overview";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "audit_logs_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      companies: {
        Row: {
          address_line: string | null;
          approved_at: string | null;
          approved_by: string | null;
          city: string | null;
          company_type: Database["public"]["Enums"]["company_type"];
          contact_person: string | null;
          created_at: string;
          email: string | null;
          gst_number: string | null;
          id: string;
          name: string;
          notes: string | null;
          phone: string | null;
          pincode: string | null;
          state: string | null;
          status: Database["public"]["Enums"]["company_status"];
          status_remarks: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          address_line?: string | null;
          approved_at?: string | null;
          approved_by?: string | null;
          city?: string | null;
          company_type: Database["public"]["Enums"]["company_type"];
          contact_person?: string | null;
          created_at?: string;
          email?: string | null;
          gst_number?: string | null;
          id?: string;
          name: string;
          notes?: string | null;
          phone?: string | null;
          pincode?: string | null;
          state?: string | null;
          status?: Database["public"]["Enums"]["company_status"];
          status_remarks?: string | null;
          updated_at?: string;
        };
        Update: {
          address_line?: string | null;
          approved_at?: string | null;
          approved_by?: string | null;
          city?: string | null;
          company_type?: Database["public"]["Enums"]["company_type"];
          contact_person?: string | null;
          created_at?: string;
          email?: string | null;
          gst_number?: string | null;
          id?: string;
          name?: string;
          notes?: string | null;
          phone?: string | null;
          pincode?: string | null;
          state?: string | null;
          status?: Database["public"]["Enums"]["company_status"];
          status_remarks?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      company_members: {
        Row: {
          company_id: string;
          created_at: string;
          id: string;
          is_active: boolean;
          role: Database["public"]["Enums"]["member_role"];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          company_id: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          role?: Database["public"]["Enums"]["member_role"];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          company_id?: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          role?: Database["public"]["Enums"]["member_role"];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "company_members_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "company_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "user_profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      deliveries: {
        Row: {
          colour_party_company_id: string;
          created_at: string;
          delivered_at: string | null;
          delivered_confirmed_by: string | null;
          delivery_address: string | null;
          delivery_number: string;
          dispatched_at: string;
          dispatched_by: string | null;
          driver_name: string | null;
          driver_phone: string | null;
          id: string;
          idempotency_key: string | null;
          order_id: string;
          otp_required: boolean;
          receiver_name: string | null;
          remarks: string | null;
          status: Database["public"]["Enums"]["delivery_status"];
          updated_at: string;
          vehicle_number: string | null;
          window_maker_company_id: string;
        };
        ComputedFields: never;
        Insert: {
          colour_party_company_id: string;
          created_at?: string;
          delivered_at?: string | null;
          delivered_confirmed_by?: string | null;
          delivery_address?: string | null;
          delivery_number: string;
          dispatched_at?: string;
          dispatched_by?: string | null;
          driver_name?: string | null;
          driver_phone?: string | null;
          id?: string;
          idempotency_key?: string | null;
          order_id: string;
          otp_required?: boolean;
          receiver_name?: string | null;
          remarks?: string | null;
          status?: Database["public"]["Enums"]["delivery_status"];
          updated_at?: string;
          vehicle_number?: string | null;
          window_maker_company_id: string;
        };
        Update: {
          colour_party_company_id?: string;
          created_at?: string;
          delivered_at?: string | null;
          delivered_confirmed_by?: string | null;
          delivery_address?: string | null;
          delivery_number?: string;
          dispatched_at?: string;
          dispatched_by?: string | null;
          driver_name?: string | null;
          driver_phone?: string | null;
          id?: string;
          idempotency_key?: string | null;
          order_id?: string;
          otp_required?: boolean;
          receiver_name?: string | null;
          remarks?: string | null;
          status?: Database["public"]["Enums"]["delivery_status"];
          updated_at?: string;
          vehicle_number?: string | null;
          window_maker_company_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "deliveries_colour_party_company_id_fkey";
            columns: ["colour_party_company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "deliveries_delivered_confirmed_by_fkey";
            columns: ["delivered_confirmed_by"];
            isOneToOne: false;
            referencedRelation: "user_profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "deliveries_dispatched_by_fkey";
            columns: ["dispatched_by"];
            isOneToOne: false;
            referencedRelation: "user_profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "deliveries_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "order_overview";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "deliveries_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "deliveries_window_maker_company_id_fkey";
            columns: ["window_maker_company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      delivery_items: {
        Row: {
          created_at: string;
          delivery_id: string;
          id: string;
          order_item_id: string;
          pieces: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          delivery_id: string;
          id?: string;
          order_item_id: string;
          pieces: number;
        };
        Update: {
          created_at?: string;
          delivery_id?: string;
          id?: string;
          order_item_id?: string;
          pieces?: number;
        };
        Relationships: [
          {
            foreignKeyName: "delivery_items_delivery_id_fkey";
            columns: ["delivery_id"];
            isOneToOne: false;
            referencedRelation: "deliveries";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "delivery_items_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: false;
            referencedRelation: "order_item_progress";
            referencedColumns: ["order_item_id"];
          },
          {
            foreignKeyName: "delivery_items_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: false;
            referencedRelation: "order_items";
            referencedColumns: ["id"];
          },
        ];
      };
      material_movements: {
        Row: {
          allocation_id: string | null;
          created_at: string;
          created_by: string | null;
          delivery_id: string | null;
          from_company_id: string | null;
          id: string;
          movement_type: Database["public"]["Enums"]["movement_type"];
          order_id: string;
          order_item_id: string | null;
          pickup_batch_id: string | null;
          pieces: number;
          remarks: string | null;
          to_company_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          allocation_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          delivery_id?: string | null;
          from_company_id?: string | null;
          id?: string;
          movement_type: Database["public"]["Enums"]["movement_type"];
          order_id: string;
          order_item_id?: string | null;
          pickup_batch_id?: string | null;
          pieces: number;
          remarks?: string | null;
          to_company_id?: string | null;
        };
        Update: {
          allocation_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          delivery_id?: string | null;
          from_company_id?: string | null;
          id?: string;
          movement_type?: Database["public"]["Enums"]["movement_type"];
          order_id?: string;
          order_item_id?: string | null;
          pickup_batch_id?: string | null;
          pieces?: number;
          remarks?: string | null;
          to_company_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "material_movements_allocation_id_fkey";
            columns: ["allocation_id"];
            isOneToOne: false;
            referencedRelation: "allocation_overview";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "material_movements_allocation_id_fkey";
            columns: ["allocation_id"];
            isOneToOne: false;
            referencedRelation: "supplier_allocations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "material_movements_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "user_profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "material_movements_delivery_id_fkey";
            columns: ["delivery_id"];
            isOneToOne: false;
            referencedRelation: "deliveries";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "material_movements_from_company_id_fkey";
            columns: ["from_company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "material_movements_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "order_overview";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "material_movements_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "material_movements_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: false;
            referencedRelation: "order_item_progress";
            referencedColumns: ["order_item_id"];
          },
          {
            foreignKeyName: "material_movements_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: false;
            referencedRelation: "order_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "material_movements_pickup_batch_id_fkey";
            columns: ["pickup_batch_id"];
            isOneToOne: false;
            referencedRelation: "pickup_batches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "material_movements_to_company_id_fkey";
            columns: ["to_company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      notification_outbox: {
        Row: {
          attempts: number;
          channel: string;
          created_at: string;
          id: string;
          last_error: string | null;
          notification_id: string;
          recipient: string | null;
          sent_at: string | null;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          channel: string;
          created_at?: string;
          id?: string;
          last_error?: string | null;
          notification_id: string;
          recipient?: string | null;
          sent_at?: string | null;
          status?: string;
        };
        Update: {
          attempts?: number;
          channel?: string;
          created_at?: string;
          id?: string;
          last_error?: string | null;
          notification_id?: string;
          recipient?: string | null;
          sent_at?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notification_outbox_notification_id_fkey";
            columns: ["notification_id"];
            isOneToOne: false;
            referencedRelation: "notifications";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications: {
        Row: {
          body: string | null;
          company_id: string | null;
          created_at: string;
          id: string;
          is_read: boolean;
          link: string | null;
          metadata: NonNullable<Json>;
          order_id: string | null;
          read_at: string | null;
          title: string;
          type: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          body?: string | null;
          company_id?: string | null;
          created_at?: string;
          id?: string;
          is_read?: boolean;
          link?: string | null;
          metadata?: NonNullable<Json>;
          order_id?: string | null;
          read_at?: string | null;
          title: string;
          type: string;
          user_id: string;
        };
        Update: {
          body?: string | null;
          company_id?: string | null;
          created_at?: string;
          id?: string;
          is_read?: boolean;
          link?: string | null;
          metadata?: NonNullable<Json>;
          order_id?: string | null;
          read_at?: string | null;
          title?: string;
          type?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_company_id_fkey";
            columns: ["company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "order_overview";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "user_profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      order_item_processing: {
        Row: {
          completed_pieces: number;
          created_at: string;
          delivered_pieces: number;
          dispatched_pieces: number;
          id: string;
          order_id: string;
          order_item_id: string;
          processing_detail_id: string;
          ready_pieces: number;
          received_pieces: number;
          rejected_pieces: number;
          remarks: string | null;
          status: Database["public"]["Enums"]["processing_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          completed_pieces?: number;
          created_at?: string;
          delivered_pieces?: number;
          dispatched_pieces?: number;
          id?: string;
          order_id: string;
          order_item_id: string;
          processing_detail_id: string;
          ready_pieces?: number;
          received_pieces?: number;
          rejected_pieces?: number;
          remarks?: string | null;
          status?: Database["public"]["Enums"]["processing_status"];
          updated_at?: string;
        };
        Update: {
          completed_pieces?: number;
          created_at?: string;
          delivered_pieces?: number;
          dispatched_pieces?: number;
          id?: string;
          order_id?: string;
          order_item_id?: string;
          processing_detail_id?: string;
          ready_pieces?: number;
          received_pieces?: number;
          rejected_pieces?: number;
          remarks?: string | null;
          status?: Database["public"]["Enums"]["processing_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "order_item_processing_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "order_overview";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_item_processing_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_item_processing_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: true;
            referencedRelation: "order_item_progress";
            referencedColumns: ["order_item_id"];
          },
          {
            foreignKeyName: "order_item_processing_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: true;
            referencedRelation: "order_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_item_processing_processing_detail_id_fkey";
            columns: ["processing_detail_id"];
            isOneToOne: false;
            referencedRelation: "processing_details";
            referencedColumns: ["id"];
          },
        ];
      };
      order_items: {
        Row: {
          created_at: string;
          id: string;
          length_feet: number;
          line_no: number;
          order_id: string;
          pieces: number;
          remarks: string | null;
          section_id: string;
          short_closed_pieces: number;
          size_id: string;
          unit: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          length_feet: number;
          line_no: number;
          order_id: string;
          pieces: number;
          remarks?: string | null;
          section_id: string;
          short_closed_pieces?: number;
          size_id: string;
          unit?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          length_feet?: number;
          line_no?: number;
          order_id?: string;
          pieces?: number;
          remarks?: string | null;
          section_id?: string;
          short_closed_pieces?: number;
          size_id?: string;
          unit?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "order_overview";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_section_id_fkey";
            columns: ["section_id"];
            isOneToOne: false;
            referencedRelation: "section_master";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_size_id_fkey";
            columns: ["size_id"];
            isOneToOne: false;
            referencedRelation: "size_master";
            referencedColumns: ["id"];
          },
        ];
      };
      order_status_history: {
        Row: {
          actor_company_name: string | null;
          actor_name: string | null;
          changed_by: string | null;
          created_at: string;
          from_status: Database["public"]["Enums"]["order_status"] | null;
          id: string;
          is_automatic: boolean;
          order_id: string;
          remarks: string | null;
          to_status: Database["public"]["Enums"]["order_status"];
        };
        ComputedFields: never;
        Insert: {
          actor_company_name?: string | null;
          actor_name?: string | null;
          changed_by?: string | null;
          created_at?: string;
          from_status?: Database["public"]["Enums"]["order_status"] | null;
          id?: string;
          is_automatic?: boolean;
          order_id: string;
          remarks?: string | null;
          to_status: Database["public"]["Enums"]["order_status"];
        };
        Update: {
          actor_company_name?: string | null;
          actor_name?: string | null;
          changed_by?: string | null;
          created_at?: string;
          from_status?: Database["public"]["Enums"]["order_status"] | null;
          id?: string;
          is_automatic?: boolean;
          order_id?: string;
          remarks?: string | null;
          to_status?: Database["public"]["Enums"]["order_status"];
        };
        Relationships: [
          {
            foreignKeyName: "order_status_history_changed_by_fkey";
            columns: ["changed_by"];
            isOneToOne: false;
            referencedRelation: "user_profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_status_history_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "order_overview";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_status_history_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
      orders: {
        Row: {
          cancelled_at: string | null;
          colour_party_company_id: string | null;
          completed_at: string | null;
          created_at: string;
          created_by: string | null;
          customer_name: string | null;
          delivery_address: string | null;
          id: string;
          idempotency_key: string | null;
          notes: string | null;
          order_number: string;
          reference: string | null;
          requested_colour: string | null;
          requested_processing_type:
            Database["public"]["Enums"]["processing_type"] | null;
          required_by_date: string | null;
          status: Database["public"]["Enums"]["order_status"];
          status_changed_at: string;
          submitted_at: string | null;
          updated_at: string;
          updated_by: string | null;
          window_maker_company_id: string;
        };
        ComputedFields: never;
        Insert: {
          cancelled_at?: string | null;
          colour_party_company_id?: string | null;
          completed_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          customer_name?: string | null;
          delivery_address?: string | null;
          id?: string;
          idempotency_key?: string | null;
          notes?: string | null;
          order_number: string;
          reference?: string | null;
          requested_colour?: string | null;
          requested_processing_type?:
            Database["public"]["Enums"]["processing_type"] | null;
          required_by_date?: string | null;
          status?: Database["public"]["Enums"]["order_status"];
          status_changed_at?: string;
          submitted_at?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          window_maker_company_id: string;
        };
        Update: {
          cancelled_at?: string | null;
          colour_party_company_id?: string | null;
          completed_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          customer_name?: string | null;
          delivery_address?: string | null;
          id?: string;
          idempotency_key?: string | null;
          notes?: string | null;
          order_number?: string;
          reference?: string | null;
          requested_colour?: string | null;
          requested_processing_type?:
            Database["public"]["Enums"]["processing_type"] | null;
          required_by_date?: string | null;
          status?: Database["public"]["Enums"]["order_status"];
          status_changed_at?: string;
          submitted_at?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          window_maker_company_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "orders_colour_party_company_id_fkey";
            columns: ["colour_party_company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "orders_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "user_profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "orders_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "user_profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "orders_window_maker_company_id_fkey";
            columns: ["window_maker_company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      pickup_batch_items: {
        Row: {
          allocation_id: string;
          created_at: string;
          expected_pieces: number;
          id: string;
          material_owner_company_id: string;
          order_item_id: string;
          picked_pieces: number | null;
          pickup_batch_id: string;
          received_pieces: number | null;
          remarks: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          allocation_id: string;
          created_at?: string;
          expected_pieces: number;
          id?: string;
          material_owner_company_id: string;
          order_item_id: string;
          picked_pieces?: number | null;
          pickup_batch_id: string;
          received_pieces?: number | null;
          remarks?: string | null;
          updated_at?: string;
        };
        Update: {
          allocation_id?: string;
          created_at?: string;
          expected_pieces?: number;
          id?: string;
          material_owner_company_id?: string;
          order_item_id?: string;
          picked_pieces?: number | null;
          pickup_batch_id?: string;
          received_pieces?: number | null;
          remarks?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pickup_batch_items_allocation_id_fkey";
            columns: ["allocation_id"];
            isOneToOne: false;
            referencedRelation: "allocation_overview";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pickup_batch_items_allocation_id_fkey";
            columns: ["allocation_id"];
            isOneToOne: false;
            referencedRelation: "supplier_allocations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pickup_batch_items_material_owner_company_id_fkey";
            columns: ["material_owner_company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pickup_batch_items_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: false;
            referencedRelation: "order_item_progress";
            referencedColumns: ["order_item_id"];
          },
          {
            foreignKeyName: "pickup_batch_items_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: false;
            referencedRelation: "order_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pickup_batch_items_pickup_batch_id_fkey";
            columns: ["pickup_batch_id"];
            isOneToOne: false;
            referencedRelation: "pickup_batches";
            referencedColumns: ["id"];
          },
        ];
      };
      pickup_batches: {
        Row: {
          assigned_person_name: string | null;
          assigned_person_phone: string | null;
          batch_number: string;
          cancel_reason: string | null;
          colour_party_company_id: string;
          created_at: string;
          created_by: string | null;
          id: string;
          idempotency_key: string | null;
          order_id: string;
          otp_required: boolean;
          picked_confirmed_by: string | null;
          picked_up_at: string | null;
          pickup_address: string | null;
          received_at: string | null;
          received_by: string | null;
          remarks: string | null;
          scheduled_at: string | null;
          source_company_id: string;
          source_type: Database["public"]["Enums"]["pickup_source_type"];
          status: Database["public"]["Enums"]["pickup_status"];
          updated_at: string;
          vehicle_number: string | null;
        };
        ComputedFields: never;
        Insert: {
          assigned_person_name?: string | null;
          assigned_person_phone?: string | null;
          batch_number: string;
          cancel_reason?: string | null;
          colour_party_company_id: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          idempotency_key?: string | null;
          order_id: string;
          otp_required?: boolean;
          picked_confirmed_by?: string | null;
          picked_up_at?: string | null;
          pickup_address?: string | null;
          received_at?: string | null;
          received_by?: string | null;
          remarks?: string | null;
          scheduled_at?: string | null;
          source_company_id: string;
          source_type: Database["public"]["Enums"]["pickup_source_type"];
          status?: Database["public"]["Enums"]["pickup_status"];
          updated_at?: string;
          vehicle_number?: string | null;
        };
        Update: {
          assigned_person_name?: string | null;
          assigned_person_phone?: string | null;
          batch_number?: string;
          cancel_reason?: string | null;
          colour_party_company_id?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          idempotency_key?: string | null;
          order_id?: string;
          otp_required?: boolean;
          picked_confirmed_by?: string | null;
          picked_up_at?: string | null;
          pickup_address?: string | null;
          received_at?: string | null;
          received_by?: string | null;
          remarks?: string | null;
          scheduled_at?: string | null;
          source_company_id?: string;
          source_type?: Database["public"]["Enums"]["pickup_source_type"];
          status?: Database["public"]["Enums"]["pickup_status"];
          updated_at?: string;
          vehicle_number?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "pickup_batches_colour_party_company_id_fkey";
            columns: ["colour_party_company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pickup_batches_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "user_profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pickup_batches_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "order_overview";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pickup_batches_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pickup_batches_picked_confirmed_by_fkey";
            columns: ["picked_confirmed_by"];
            isOneToOne: false;
            referencedRelation: "user_profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pickup_batches_received_by_fkey";
            columns: ["received_by"];
            isOneToOne: false;
            referencedRelation: "user_profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pickup_batches_source_company_id_fkey";
            columns: ["source_company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      processing_details: {
        Row: {
          colour_code: string | null;
          colour_name: string | null;
          colour_party_company_id: string;
          completed_at: string | null;
          created_at: string;
          details: string | null;
          id: string;
          order_id: string;
          processing_type:
            Database["public"]["Enums"]["processing_type"] | null;
          remarks: string | null;
          started_at: string | null;
          started_by: string | null;
          status: Database["public"]["Enums"]["processing_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          colour_code?: string | null;
          colour_name?: string | null;
          colour_party_company_id: string;
          completed_at?: string | null;
          created_at?: string;
          details?: string | null;
          id?: string;
          order_id: string;
          processing_type?:
            Database["public"]["Enums"]["processing_type"] | null;
          remarks?: string | null;
          started_at?: string | null;
          started_by?: string | null;
          status?: Database["public"]["Enums"]["processing_status"];
          updated_at?: string;
        };
        Update: {
          colour_code?: string | null;
          colour_name?: string | null;
          colour_party_company_id?: string;
          completed_at?: string | null;
          created_at?: string;
          details?: string | null;
          id?: string;
          order_id?: string;
          processing_type?:
            Database["public"]["Enums"]["processing_type"] | null;
          remarks?: string | null;
          started_at?: string | null;
          started_by?: string | null;
          status?: Database["public"]["Enums"]["processing_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "processing_details_colour_party_company_id_fkey";
            columns: ["colour_party_company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "processing_details_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: true;
            referencedRelation: "order_overview";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "processing_details_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: true;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "processing_details_started_by_fkey";
            columns: ["started_by"];
            isOneToOne: false;
            referencedRelation: "user_profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      section_master: {
        Row: {
          code: string | null;
          created_at: string;
          description: string | null;
          id: string;
          is_active: boolean;
          is_demo: boolean;
          name: string;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          code?: string | null;
          created_at?: string;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          is_demo?: boolean;
          name: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          code?: string | null;
          created_at?: string;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          is_demo?: boolean;
          name?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      section_size_mapping: {
        Row: {
          created_at: string;
          id: string;
          is_active: boolean;
          section_id: string;
          size_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          section_id: string;
          size_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          section_id?: string;
          size_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "section_size_mapping_section_id_fkey";
            columns: ["section_id"];
            isOneToOne: false;
            referencedRelation: "section_master";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "section_size_mapping_size_id_fkey";
            columns: ["size_id"];
            isOneToOne: false;
            referencedRelation: "size_master";
            referencedColumns: ["id"];
          },
        ];
      };
      size_master: {
        Row: {
          created_at: string;
          id: string;
          is_active: boolean;
          is_demo: boolean;
          label: string | null;
          size_mm: number;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          is_demo?: boolean;
          label?: string | null;
          size_mm: number;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_active?: boolean;
          is_demo?: boolean;
          label?: string | null;
          size_mm?: number;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      supplier_allocation_rates: {
        Row: {
          allocation_id: string;
          created_at: string;
          currency: string;
          notes: string | null;
          rate: number | null;
          rate_unit: string | null;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          allocation_id: string;
          created_at?: string;
          currency?: string;
          notes?: string | null;
          rate?: number | null;
          rate_unit?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          allocation_id?: string;
          created_at?: string;
          currency?: string;
          notes?: string | null;
          rate?: number | null;
          rate_unit?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "supplier_allocation_rates_allocation_id_fkey";
            columns: ["allocation_id"];
            isOneToOne: true;
            referencedRelation: "allocation_overview";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "supplier_allocation_rates_allocation_id_fkey";
            columns: ["allocation_id"];
            isOneToOne: true;
            referencedRelation: "supplier_allocations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "supplier_allocation_rates_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "user_profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      supplier_allocations: {
        Row: {
          allocated_pieces: number;
          confirmed_pieces: number;
          created_at: string;
          created_by: string | null;
          id: string;
          order_id: string;
          order_item_id: string;
          previous_allocation_id: string | null;
          ready_at: string | null;
          ready_pieces: number;
          remarks: string | null;
          responded_at: string | null;
          responded_by: string | null;
          source: Database["public"]["Enums"]["allocation_source"];
          status: Database["public"]["Enums"]["allocation_status"];
          supplier_company_id: string;
          supplier_remarks: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          allocated_pieces: number;
          confirmed_pieces?: number;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          order_id: string;
          order_item_id: string;
          previous_allocation_id?: string | null;
          ready_at?: string | null;
          ready_pieces?: number;
          remarks?: string | null;
          responded_at?: string | null;
          responded_by?: string | null;
          source?: Database["public"]["Enums"]["allocation_source"];
          status?: Database["public"]["Enums"]["allocation_status"];
          supplier_company_id: string;
          supplier_remarks?: string | null;
          updated_at?: string;
        };
        Update: {
          allocated_pieces?: number;
          confirmed_pieces?: number;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          order_id?: string;
          order_item_id?: string;
          previous_allocation_id?: string | null;
          ready_at?: string | null;
          ready_pieces?: number;
          remarks?: string | null;
          responded_at?: string | null;
          responded_by?: string | null;
          source?: Database["public"]["Enums"]["allocation_source"];
          status?: Database["public"]["Enums"]["allocation_status"];
          supplier_company_id?: string;
          supplier_remarks?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "supplier_allocations_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "user_profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "supplier_allocations_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "order_overview";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "supplier_allocations_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "supplier_allocations_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: false;
            referencedRelation: "order_item_progress";
            referencedColumns: ["order_item_id"];
          },
          {
            foreignKeyName: "supplier_allocations_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: false;
            referencedRelation: "order_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "supplier_allocations_previous_allocation_id_fkey";
            columns: ["previous_allocation_id"];
            isOneToOne: false;
            referencedRelation: "allocation_overview";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "supplier_allocations_previous_allocation_id_fkey";
            columns: ["previous_allocation_id"];
            isOneToOne: false;
            referencedRelation: "supplier_allocations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "supplier_allocations_responded_by_fkey";
            columns: ["responded_by"];
            isOneToOne: false;
            referencedRelation: "user_profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "supplier_allocations_supplier_company_id_fkey";
            columns: ["supplier_company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      user_profiles: {
        Row: {
          created_at: string;
          email: string | null;
          full_name: string;
          id: string;
          is_active: boolean;
          is_super_admin: boolean;
          phone: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email?: string | null;
          full_name?: string;
          id: string;
          is_active?: boolean;
          is_super_admin?: boolean;
          phone?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          email?: string | null;
          full_name?: string;
          id?: string;
          is_active?: boolean;
          is_super_admin?: boolean;
          phone?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      verification_codes: {
        Row: {
          attempts: number;
          code: string;
          created_at: string;
          entity_id: string;
          expires_at: string;
          holder_company_id: string;
          id: string;
          max_attempts: number;
          order_id: string;
          purpose: string;
          verified_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          code: string;
          created_at?: string;
          entity_id: string;
          expires_at?: string;
          holder_company_id: string;
          id?: string;
          max_attempts?: number;
          order_id: string;
          purpose: string;
          verified_at?: string | null;
        };
        Update: {
          attempts?: number;
          code?: string;
          created_at?: string;
          entity_id?: string;
          expires_at?: string;
          holder_company_id?: string;
          id?: string;
          max_attempts?: number;
          order_id?: string;
          purpose?: string;
          verified_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "verification_codes_holder_company_id_fkey";
            columns: ["holder_company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "verification_codes_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "order_overview";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "verification_codes_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      allocation_overview: {
        Row: {
          allocated_pieces: number;
          colour_party_company_id: string | null;
          confirmed_pieces: number;
          created_at: string;
          id: string;
          length_feet: number;
          line_no: number;
          line_pieces: number;
          order_id: string;
          order_item_id: string;
          order_number: string;
          order_status: Database["public"]["Enums"]["order_status"];
          picked_pieces: number | null;
          previous_allocation_id: string | null;
          ready_at: string | null;
          ready_pieces: number;
          received_pieces: number | null;
          remarks: string | null;
          required_by_date: string | null;
          responded_at: string | null;
          scheduled_pieces: number | null;
          section_id: string;
          section_name: string;
          size_mm: number;
          source: Database["public"]["Enums"]["allocation_source"];
          status: Database["public"]["Enums"]["allocation_status"];
          supplier_company_id: string;
          supplier_name: string | null;
          supplier_remarks: string | null;
          updated_at: string;
          window_maker_company_id: string;
          window_maker_name: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "order_items_section_id_fkey";
            columns: ["section_id"];
            isOneToOne: false;
            referencedRelation: "section_master";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "orders_colour_party_company_id_fkey";
            columns: ["colour_party_company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "orders_window_maker_company_id_fkey";
            columns: ["window_maker_company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "supplier_allocations_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "order_overview";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "supplier_allocations_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "supplier_allocations_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: false;
            referencedRelation: "order_item_progress";
            referencedColumns: ["order_item_id"];
          },
          {
            foreignKeyName: "supplier_allocations_order_item_id_fkey";
            columns: ["order_item_id"];
            isOneToOne: false;
            referencedRelation: "order_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "supplier_allocations_previous_allocation_id_fkey";
            columns: ["previous_allocation_id"];
            isOneToOne: false;
            referencedRelation: "allocation_overview";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "supplier_allocations_previous_allocation_id_fkey";
            columns: ["previous_allocation_id"];
            isOneToOne: false;
            referencedRelation: "supplier_allocations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "supplier_allocations_supplier_company_id_fkey";
            columns: ["supplier_company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
      order_item_progress: {
        Row: {
          accepted_pieces: number | null;
          completed_pieces: number | null;
          delivered_pieces: number | null;
          dispatched_pieces: number | null;
          effective_pieces: number | null;
          length_feet: number;
          line_no: number;
          order_id: string;
          order_item_id: string;
          pending_pieces: number | null;
          picked_pieces: number | null;
          pieces: number;
          processing_status:
            Database["public"]["Enums"]["processing_status"] | null;
          ready_pieces: number | null;
          received_pieces: number | null;
          rejected_pieces: number | null;
          remarks: string | null;
          running_feet: number | null;
          scheduled_pieces: number | null;
          section_code: string | null;
          section_id: string;
          section_name: string;
          short_closed_pieces: number;
          size_id: string;
          size_mm: number;
          supplier_ready_pieces: number | null;
          unallocated_pieces: number | null;
          unit: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "order_overview";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_order_id_fkey";
            columns: ["order_id"];
            isOneToOne: false;
            referencedRelation: "orders";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_section_id_fkey";
            columns: ["section_id"];
            isOneToOne: false;
            referencedRelation: "section_master";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "order_items_size_id_fkey";
            columns: ["size_id"];
            isOneToOne: false;
            referencedRelation: "size_master";
            referencedColumns: ["id"];
          },
        ];
      };
      order_overview: {
        Row: {
          accepted_pieces: number | null;
          cancelled_at: string | null;
          colour_party_company_id: string | null;
          colour_party_name: string | null;
          completed_at: string | null;
          completed_pieces: number | null;
          created_at: string;
          customer_name: string | null;
          delivered_pieces: number | null;
          effective_pieces: number | null;
          id: string;
          is_delayed: boolean | null;
          line_count: number | null;
          order_number: string;
          pending_pieces: number | null;
          picked_pieces: number | null;
          received_pieces: number | null;
          reference: string | null;
          rejected_pieces: number | null;
          requested_colour: string | null;
          requested_processing_type:
            Database["public"]["Enums"]["processing_type"] | null;
          required_by_date: string | null;
          status: Database["public"]["Enums"]["order_status"];
          status_changed_at: string;
          submitted_at: string | null;
          total_pieces: number | null;
          total_running_feet: number | null;
          updated_at: string;
          window_maker_company_id: string;
          window_maker_name: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "orders_colour_party_company_id_fkey";
            columns: ["colour_party_company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "orders_window_maker_company_id_fkey";
            columns: ["window_maker_company_id"];
            isOneToOne: false;
            referencedRelation: "companies";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Functions: {
      admin_assign_member: {
        Args: {
          p_active?: boolean;
          p_company_id: string;
          p_role: string;
          p_user_id: string;
        };
        Returns: undefined;
      };
      admin_broadcast_notification: {
        Args: {
          p_body: string;
          p_company_id?: string;
          p_company_type?: string;
          p_title: string;
        };
        Returns: number;
      };
      admin_log: {
        Args: {
          p_action: string;
          p_details: Json;
          p_entity_id: string;
          p_entity_type: string;
        };
        Returns: undefined;
      };
      admin_set_company_status: {
        Args: { p_company_id: string; p_remarks?: string; p_status: string };
        Returns: undefined;
      };
      admin_set_user_flags: {
        Args: {
          p_full_name?: string;
          p_is_active?: boolean;
          p_is_super_admin?: boolean;
          p_phone?: string;
          p_user_id: string;
        };
        Returns: undefined;
      };
      allocate_order_items: {
        Args: {
          p_allocations: Json;
          p_idempotency_key?: string;
          p_order_id: string;
        };
        Returns: number;
      };
      assign_pickup_batch: {
        Args: {
          p_batch_id: string;
          p_person_name: string;
          p_person_phone: string;
          p_scheduled_at: string;
          p_vehicle_number: string;
        };
        Returns: undefined;
      };
      can_upload_attachment: { Args: { p_order_id: string }; Returns: boolean };
      cancel_allocation: {
        Args: { p_allocation_id: string; p_reason: string };
        Returns: undefined;
      };
      cancel_order: {
        Args: { p_order_id: string; p_reason: string };
        Returns: undefined;
      };
      cancel_pickup_batch: {
        Args: { p_batch_id: string; p_reason: string };
        Returns: undefined;
      };
      complete_order: {
        Args: { p_order_id: string; p_remarks?: string };
        Returns: undefined;
      };
      confirm_delivery: {
        Args: {
          p_delivery_id: string;
          p_otp?: string;
          p_receiver_name?: string;
          p_remarks?: string;
        };
        Returns: Json;
      };
      confirm_pickup: {
        Args: {
          p_batch_id: string;
          p_items: Json;
          p_otp?: string;
          p_remarks?: string;
        };
        Returns: Json;
      };
      confirm_pickup_receipt: {
        Args: { p_batch_id: string; p_items: Json; p_remarks?: string };
        Returns: undefined;
      };
      create_dispatch: {
        Args: {
          p_idempotency_key?: string;
          p_order_id: string;
          p_payload: Json;
        };
        Returns: string;
      };
      create_pickup_batch: {
        Args: {
          p_idempotency_key?: string;
          p_order_id: string;
          p_payload: Json;
        };
        Returns: string;
      };
      delete_attachment: { Args: { p_attachment_id: string }; Returns: string };
      delete_draft_order: { Args: { p_order_id: string }; Returns: undefined };
      hold_order: {
        Args: { p_order_id: string; p_reason: string };
        Returns: undefined;
      };
      mark_allocation_ready: {
        Args: {
          p_allocation_id: string;
          p_ready_pieces: number;
          p_remarks?: string;
        };
        Returns: undefined;
      };
      mark_notifications_read: { Args: { p_ids?: string[] }; Returns: number };
      mark_ready_for_delivery: {
        Args: {
          p_idempotency_key?: string;
          p_items: Json;
          p_order_id: string;
          p_remarks?: string;
        };
        Returns: undefined;
      };
      mark_rework: {
        Args: { p_order_item_id: string; p_pieces: number; p_remarks: string };
        Returns: undefined;
      };
      record_processing_output: {
        Args: {
          p_idempotency_key?: string;
          p_items: Json;
          p_order_id: string;
          p_remarks?: string;
        };
        Returns: Database["public"]["Enums"]["processing_status"];
      };
      regenerate_verification_code: {
        Args: { p_entity_id: string; p_purpose: string };
        Returns: undefined;
      };
      register_attachment: { Args: { p: Json }; Returns: string };
      respond_to_allocation: {
        Args: {
          p_allocation_id: string;
          p_confirmed_pieces?: number;
          p_decision: string;
          p_rate?: number;
          p_rate_unit?: string;
          p_remarks?: string;
        };
        Returns: undefined;
      };
      respond_to_allocations: { Args: { p_responses: Json }; Returns: number };
      resume_order: {
        Args: { p_order_id: string; p_remarks?: string };
        Returns: undefined;
      };
      save_order_draft: {
        Args: {
          p_header: Json;
          p_idempotency_key?: string;
          p_items: Json;
          p_order_id: string;
        };
        Returns: string;
      };
      short_close_item: {
        Args: { p_order_item_id: string; p_pieces: number; p_remarks: string };
        Returns: undefined;
      };
      start_processing: {
        Args: {
          p_colour_code?: string;
          p_colour_name: string;
          p_details?: string;
          p_order_id: string;
          p_processing_type: string;
          p_remarks?: string;
        };
        Returns: undefined;
      };
      submit_order: {
        Args: { p_order_id: string; p_remarks?: string };
        Returns: undefined;
      };
      update_allocation_rate: {
        Args: {
          p_allocation_id: string;
          p_notes?: string;
          p_rate: number;
          p_rate_unit: string;
        };
        Returns: undefined;
      };
      update_my_company: { Args: { p: Json }; Returns: undefined };
      update_processing_info: {
        Args: {
          p_colour_code: string;
          p_colour_name: string;
          p_details: string;
          p_order_id: string;
          p_processing_type: string;
        };
        Returns: undefined;
      };
    };
    Enums: {
      allocation_source: "SUPPLIER" | "OWN_STOCK";
      allocation_status:
        | "PENDING"
        | "ACCEPTED"
        | "PARTIALLY_ACCEPTED"
        | "REJECTED"
        | "READY_FOR_PICKUP"
        | "PARTIALLY_PICKED"
        | "PICKED_UP"
        | "CLOSED"
        | "CANCELLED";
      attachment_category:
        | "ORDER_BILL"
        | "SECTION_REFERENCE"
        | "PICKUP_PHOTO"
        | "MATERIAL_RECEIVED"
        | "PROCESSING_BEFORE"
        | "PROCESSING_AFTER"
        | "DELIVERY_PROOF"
        | "OTHER";
      company_status: "PENDING" | "ACTIVE" | "SUSPENDED";
      company_type: "WINDOW_MAKER" | "SUPPLIER" | "COLOUR_PARTY";
      delivery_status: "DISPATCHED" | "DELIVERED" | "CANCELLED";
      member_role: "OWNER" | "MANAGER" | "STAFF" | "DRIVER";
      movement_type:
        | "PICKED_UP"
        | "RECEIVED"
        | "PROCESSING_COMPLETED"
        | "PROCESSING_REJECTED"
        | "REWORK"
        | "READY_FOR_DELIVERY"
        | "DISPATCHED"
        | "DELIVERED";
      order_status:
        | "DRAFT"
        | "SUBMITTED"
        | "SUPPLIER_REVIEW"
        | "PARTIALLY_ACCEPTED"
        | "REQUIRES_REALLOCATION"
        | "SUPPLIER_CONFIRMED"
        | "PICKUP_IN_PROGRESS"
        | "MATERIAL_RECEIVED"
        | "PROCESSING"
        | "PROCESSING_COMPLETED"
        | "READY_FOR_DELIVERY"
        | "DISPATCHED"
        | "DELIVERED"
        | "COMPLETED"
        | "ON_HOLD"
        | "CANCELLED";
      pickup_source_type: "SUPPLIER_WAREHOUSE" | "WINDOW_MAKER_WORKSHOP";
      pickup_status:
        | "PENDING"
        | "ASSIGNED"
        | "PICKED_UP"
        | "PARTIALLY_RECEIVED"
        | "RECEIVED"
        | "CANCELLED";
      processing_status:
        | "PENDING"
        | "IN_PROGRESS"
        | "PARTIALLY_COMPLETED"
        | "COMPLETED"
        | "REWORK_REQUIRED";
      processing_type: "ANODIZING" | "POWDER_COATING" | "OTHER";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      allocation_source: ["SUPPLIER", "OWN_STOCK"],
      allocation_status: [
        "PENDING",
        "ACCEPTED",
        "PARTIALLY_ACCEPTED",
        "REJECTED",
        "READY_FOR_PICKUP",
        "PARTIALLY_PICKED",
        "PICKED_UP",
        "CLOSED",
        "CANCELLED",
      ],
      attachment_category: [
        "ORDER_BILL",
        "SECTION_REFERENCE",
        "PICKUP_PHOTO",
        "MATERIAL_RECEIVED",
        "PROCESSING_BEFORE",
        "PROCESSING_AFTER",
        "DELIVERY_PROOF",
        "OTHER",
      ],
      company_status: ["PENDING", "ACTIVE", "SUSPENDED"],
      company_type: ["WINDOW_MAKER", "SUPPLIER", "COLOUR_PARTY"],
      delivery_status: ["DISPATCHED", "DELIVERED", "CANCELLED"],
      member_role: ["OWNER", "MANAGER", "STAFF", "DRIVER"],
      movement_type: [
        "PICKED_UP",
        "RECEIVED",
        "PROCESSING_COMPLETED",
        "PROCESSING_REJECTED",
        "REWORK",
        "READY_FOR_DELIVERY",
        "DISPATCHED",
        "DELIVERED",
      ],
      order_status: [
        "DRAFT",
        "SUBMITTED",
        "SUPPLIER_REVIEW",
        "PARTIALLY_ACCEPTED",
        "REQUIRES_REALLOCATION",
        "SUPPLIER_CONFIRMED",
        "PICKUP_IN_PROGRESS",
        "MATERIAL_RECEIVED",
        "PROCESSING",
        "PROCESSING_COMPLETED",
        "READY_FOR_DELIVERY",
        "DISPATCHED",
        "DELIVERED",
        "COMPLETED",
        "ON_HOLD",
        "CANCELLED",
      ],
      pickup_source_type: ["SUPPLIER_WAREHOUSE", "WINDOW_MAKER_WORKSHOP"],
      pickup_status: [
        "PENDING",
        "ASSIGNED",
        "PICKED_UP",
        "PARTIALLY_RECEIVED",
        "RECEIVED",
        "CANCELLED",
      ],
      processing_status: [
        "PENDING",
        "IN_PROGRESS",
        "PARTIALLY_COMPLETED",
        "COMPLETED",
        "REWORK_REQUIRED",
      ],
      processing_type: ["ANODIZING", "POWDER_COATING", "OTHER"],
    },
  },
} as const;
