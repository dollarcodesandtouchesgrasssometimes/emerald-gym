// Database types for the Supabase schema in supabase/migrations.
// Generated from the migrations by a local schema check (Day 3, stage 1). Once the project is
// linked, regenerate with:  npx supabase gen types typescript --linked > src/types/database.ts
// Do not edit by hand.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  public: {
    Tables: {
      announcements: {
        Row: {
          id: string
          gym_id: string
          title: string
          body: string
          audience: Database['public']['Enums']['announcement_audience']
          channels: Database['public']['Enums']['notification_channel'][]
          status: Database['public']['Enums']['announcement_status']
          is_pinned: boolean
          published_at: string | null
          expires_at: string | null
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          gym_id: string
          title: string
          body: string
          audience?: Database['public']['Enums']['announcement_audience']
          channels?: Database['public']['Enums']['notification_channel'][]
          status?: Database['public']['Enums']['announcement_status']
          is_pinned?: boolean
          published_at?: string | null
          expires_at?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          gym_id?: string
          title?: string
          body?: string
          audience?: Database['public']['Enums']['announcement_audience']
          channels?: Database['public']['Enums']['notification_channel'][]
          status?: Database['public']['Enums']['announcement_status']
          is_pinned?: boolean
          published_at?: string | null
          expires_at?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      assistant_conversations: {
        Row: {
          id: string
          gym_id: string
          member_id: string
          title: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          gym_id?: string
          member_id?: string
          title?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          gym_id?: string
          member_id?: string
          title?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      assistant_messages: {
        Row: {
          id: string
          member_id: string
          conversation_id: string
          role: Database['public']['Enums']['assistant_role']
          text: string
          is_demo: boolean
          provider: string
          created_at: string
        }
        Insert: {
          id?: string
          member_id?: string
          conversation_id: string
          role: Database['public']['Enums']['assistant_role']
          text: string
          is_demo?: boolean
          provider?: string
          created_at?: string
        }
        Update: {
          id?: string
          member_id?: string
          conversation_id?: string
          role?: Database['public']['Enums']['assistant_role']
          text?: string
          is_demo?: boolean
          provider?: string
          created_at?: string
        }
        Relationships: []
      }
      attendance: {
        Row: {
          id: string
          gym_id: string
          member_id: string
          check_in_at: string
          check_out_at: string | null
          method: Database['public']['Enums']['check_in_method']
          recorded_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          gym_id: string
          member_id: string
          check_in_at?: string
          check_out_at?: string | null
          method: Database['public']['Enums']['check_in_method']
          recorded_by?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          gym_id?: string
          member_id?: string
          check_in_at?: string
          check_out_at?: string | null
          method?: Database['public']['Enums']['check_in_method']
          recorded_by?: string | null
          created_at?: string
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          id: number
          gym_id: string | null
          actor_id: string | null
          actor_role: string | null
          action: string
          table_name: string
          record_id: string | null
          old_data: Json | null
          new_data: Json | null
          created_at: string
        }
        Insert: {
          id?: number
          gym_id?: string | null
          actor_id?: string | null
          actor_role?: string | null
          action: string
          table_name: string
          record_id?: string | null
          old_data?: Json | null
          new_data?: Json | null
          created_at?: string
        }
        Update: {
          id?: number
          gym_id?: string | null
          actor_id?: string | null
          actor_role?: string | null
          action?: string
          table_name?: string
          record_id?: string | null
          old_data?: Json | null
          new_data?: Json | null
          created_at?: string
        }
        Relationships: []
      }
      automation_rules: {
        Row: {
          id: string
          gym_id: string
          kind: Database['public']['Enums']['automation_kind']
          name: string
          is_enabled: boolean
          offset_days: number
          frequency: Database['public']['Enums']['report_frequency']
          channels: Database['public']['Enums']['notification_channel'][]
          message_template: string
          last_run_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          gym_id: string
          kind: Database['public']['Enums']['automation_kind']
          name: string
          is_enabled?: boolean
          offset_days?: number
          frequency?: Database['public']['Enums']['report_frequency']
          channels?: Database['public']['Enums']['notification_channel'][]
          message_template: string
          last_run_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          gym_id?: string
          kind?: Database['public']['Enums']['automation_kind']
          name?: string
          is_enabled?: boolean
          offset_days?: number
          frequency?: Database['public']['Enums']['report_frequency']
          channels?: Database['public']['Enums']['notification_channel'][]
          message_template?: string
          last_run_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      body_measurements: {
        Row: {
          id: string
          gym_id: string
          member_id: string
          measured_on: string
          weight_kg: number | null
          body_fat_percent: number | null
          waist_cm: number | null
          chest_cm: number | null
          hips_cm: number | null
          arm_cm: number | null
          thigh_cm: number | null
          shoulders_cm: number | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          gym_id?: string
          member_id?: string
          measured_on: string
          weight_kg?: number | null
          body_fat_percent?: number | null
          waist_cm?: number | null
          chest_cm?: number | null
          hips_cm?: number | null
          arm_cm?: number | null
          thigh_cm?: number | null
          shoulders_cm?: number | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          gym_id?: string
          member_id?: string
          measured_on?: string
          weight_kg?: number | null
          body_fat_percent?: number | null
          waist_cm?: number | null
          chest_cm?: number | null
          hips_cm?: number | null
          arm_cm?: number | null
          thigh_cm?: number | null
          shoulders_cm?: number | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      exercises: {
        Row: {
          id: string
          gym_id: string | null
          name: string
          primary_muscle: Database['public']['Enums']['muscle_group']
          secondary_muscles: Database['public']['Enums']['muscle_group'][]
          equipment: Database['public']['Enums']['equipment']
          difficulty: Database['public']['Enums']['difficulty']
          tracking: Database['public']['Enums']['exercise_tracking']
          instructions: string
          steps: string[]
          media_path: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          gym_id?: string | null
          name: string
          primary_muscle: Database['public']['Enums']['muscle_group']
          secondary_muscles?: Database['public']['Enums']['muscle_group'][]
          equipment: Database['public']['Enums']['equipment']
          difficulty: Database['public']['Enums']['difficulty']
          tracking: Database['public']['Enums']['exercise_tracking']
          instructions?: string
          steps?: string[]
          media_path?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          gym_id?: string | null
          name?: string
          primary_muscle?: Database['public']['Enums']['muscle_group']
          secondary_muscles?: Database['public']['Enums']['muscle_group'][]
          equipment?: Database['public']['Enums']['equipment']
          difficulty?: Database['public']['Enums']['difficulty']
          tracking?: Database['public']['Enums']['exercise_tracking']
          instructions?: string
          steps?: string[]
          media_path?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      expenses: {
        Row: {
          id: string
          gym_id: string
          category: Database['public']['Enums']['expense_category']
          description: string
          amount_minor: number
          currency: string
          spent_on: string
          method: Database['public']['Enums']['payment_method']
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          gym_id: string
          category: Database['public']['Enums']['expense_category']
          description: string
          amount_minor: number
          currency: string
          spent_on: string
          method: Database['public']['Enums']['payment_method']
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          gym_id?: string
          category?: Database['public']['Enums']['expense_category']
          description?: string
          amount_minor?: number
          currency?: string
          spent_on?: string
          method?: Database['public']['Enums']['payment_method']
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      fitness_profiles: {
        Row: {
          member_id: string
          gym_id: string
          height_cm: number | null
          activity_level: Database['public']['Enums']['activity_level']
          diet: Database['public']['Enums']['diet_preference']
          goal_weight_kg: number | null
          goal_body_fat_percent: number | null
          goal_waist_cm: number | null
          updated_at: string
        }
        Insert: {
          member_id?: string
          gym_id?: string
          height_cm?: number | null
          activity_level?: Database['public']['Enums']['activity_level']
          diet?: Database['public']['Enums']['diet_preference']
          goal_weight_kg?: number | null
          goal_body_fat_percent?: number | null
          goal_waist_cm?: number | null
          updated_at?: string
        }
        Update: {
          member_id?: string
          gym_id?: string
          height_cm?: number | null
          activity_level?: Database['public']['Enums']['activity_level']
          diet?: Database['public']['Enums']['diet_preference']
          goal_weight_kg?: number | null
          goal_body_fat_percent?: number | null
          goal_waist_cm?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      foods: {
        Row: {
          id: string
          gym_id: string | null
          created_by_member_id: string | null
          source: Database['public']['Enums']['food_source']
          name: string
          cuisine: Database['public']['Enums']['cuisine']
          category: Database['public']['Enums']['food_category']
          serving_size: string
          serving_grams: number | null
          calories: number
          protein_grams: number
          carbs_grams: number
          fat_grams: number
          diet: Database['public']['Enums']['diet_type']
          data_source: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          gym_id?: string | null
          created_by_member_id?: string | null
          source: Database['public']['Enums']['food_source']
          name: string
          cuisine?: Database['public']['Enums']['cuisine']
          category?: Database['public']['Enums']['food_category']
          serving_size: string
          serving_grams?: number | null
          calories: number
          protein_grams?: number
          carbs_grams?: number
          fat_grams?: number
          diet: Database['public']['Enums']['diet_type']
          data_source?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          gym_id?: string | null
          created_by_member_id?: string | null
          source?: Database['public']['Enums']['food_source']
          name?: string
          cuisine?: Database['public']['Enums']['cuisine']
          category?: Database['public']['Enums']['food_category']
          serving_size?: string
          serving_grams?: number | null
          calories?: number
          protein_grams?: number
          carbs_grams?: number
          fat_grams?: number
          diet?: Database['public']['Enums']['diet_type']
          data_source?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      gym_settings: {
        Row: {
          gym_id: string
          settings: Json
          feature_flags: Json
          updated_at: string
        }
        Insert: {
          gym_id: string
          settings?: Json
          feature_flags?: Json
          updated_at?: string
        }
        Update: {
          gym_id?: string
          settings?: Json
          feature_flags?: Json
          updated_at?: string
        }
        Relationships: []
      }
      gyms: {
        Row: {
          id: string
          name: string
          legal_name: string
          locale: string
          currency: string
          time_zone: string
          week_starts_on: number
          receipt_prefix: string
          next_receipt_number: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          name: string
          legal_name?: string
          locale?: string
          currency?: string
          time_zone?: string
          week_starts_on?: number
          receipt_prefix?: string
          next_receipt_number?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          name?: string
          legal_name?: string
          locale?: string
          currency?: string
          time_zone?: string
          week_starts_on?: number
          receipt_prefix?: string
          next_receipt_number?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      member_notes: {
        Row: {
          member_id: string
          gym_id: string
          notes: string
          updated_at: string
        }
        Insert: {
          member_id: string
          gym_id: string
          notes?: string
          updated_at?: string
        }
        Update: {
          member_id?: string
          gym_id?: string
          notes?: string
          updated_at?: string
        }
        Relationships: []
      }
      member_notifications: {
        Row: {
          id: string
          gym_id: string
          member_id: string
          automation_rule_id: string | null
          kind: Database['public']['Enums']['automation_kind']
          title: string
          body: string
          href: string | null
          dedupe_key: string
          created_at: string
        }
        Insert: {
          id?: string
          gym_id: string
          member_id: string
          automation_rule_id?: string | null
          kind: Database['public']['Enums']['automation_kind']
          title: string
          body: string
          href?: string | null
          dedupe_key: string
          created_at?: string
        }
        Update: {
          id?: string
          gym_id?: string
          member_id?: string
          automation_rule_id?: string | null
          kind?: Database['public']['Enums']['automation_kind']
          title?: string
          body?: string
          href?: string | null
          dedupe_key?: string
          created_at?: string
        }
        Relationships: []
      }
      member_preferences: {
        Row: {
          member_id: string
          gym_id: string
          membership_reminders: boolean
          activity_reminders: boolean
          announcements: boolean
          updated_at: string
        }
        Insert: {
          member_id?: string
          gym_id?: string
          membership_reminders?: boolean
          activity_reminders?: boolean
          announcements?: boolean
          updated_at?: string
        }
        Update: {
          member_id?: string
          gym_id?: string
          membership_reminders?: boolean
          activity_reminders?: boolean
          announcements?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      members: {
        Row: {
          id: string
          gym_id: string
          member_code: string
          first_name: string
          last_name: string
          email: string
          phone: string
          gender: Database['public']['Enums']['gender']
          date_of_birth: string | null
          joined_on: string
          goal: Database['public']['Enums']['fitness_goal']
          trainer_id: string | null
          emergency_contact_name: string
          emergency_contact_phone: string
          share_fitness_with_trainer: boolean
          archived_at: string | null
          created_at: string
          updated_at: string
          app_invited_at: string | null
        }
        Insert: {
          id?: string
          gym_id: string
          member_code: string
          first_name: string
          last_name?: string
          email?: string
          phone?: string
          gender?: Database['public']['Enums']['gender']
          date_of_birth?: string | null
          joined_on?: string
          goal?: Database['public']['Enums']['fitness_goal']
          trainer_id?: string | null
          emergency_contact_name?: string
          emergency_contact_phone?: string
          share_fitness_with_trainer?: boolean
          archived_at?: string | null
          created_at?: string
          updated_at?: string
          app_invited_at?: string | null
        }
        Update: {
          id?: string
          gym_id?: string
          member_code?: string
          first_name?: string
          last_name?: string
          email?: string
          phone?: string
          gender?: Database['public']['Enums']['gender']
          date_of_birth?: string | null
          joined_on?: string
          goal?: Database['public']['Enums']['fitness_goal']
          trainer_id?: string | null
          emergency_contact_name?: string
          emergency_contact_phone?: string
          share_fitness_with_trainer?: boolean
          archived_at?: string | null
          created_at?: string
          updated_at?: string
          app_invited_at?: string | null
        }
        Relationships: []
      }
      membership_plans: {
        Row: {
          id: string
          gym_id: string
          name: string
          duration_months: number
          price_minor: number
          currency: string
          discount_percent: number
          description: string
          benefits: string[]
          is_active: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          gym_id: string
          name: string
          duration_months: number
          price_minor: number
          currency: string
          discount_percent?: number
          description?: string
          benefits?: string[]
          is_active?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          gym_id?: string
          name?: string
          duration_months?: number
          price_minor?: number
          currency?: string
          discount_percent?: number
          description?: string
          benefits?: string[]
          is_active?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      memberships: {
        Row: {
          id: string
          gym_id: string
          member_id: string
          plan_id: string
          start_date: string
          end_date: string
          price_minor: number
          currency: string
          kind: Database['public']['Enums']['membership_kind']
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          gym_id: string
          member_id: string
          plan_id: string
          start_date: string
          end_date: string
          price_minor: number
          currency: string
          kind: Database['public']['Enums']['membership_kind']
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          gym_id?: string
          member_id?: string
          plan_id?: string
          start_date?: string
          end_date?: string
          price_minor?: number
          currency?: string
          kind?: Database['public']['Enums']['membership_kind']
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      notification_deliveries: {
        Row: {
          id: string
          gym_id: string
          source_kind: Database['public']['Enums']['delivery_source']
          announcement_id: string | null
          automation_rule_id: string | null
          label: string
          recipient_count: number
          channel: Database['public']['Enums']['notification_channel']
          status: Database['public']['Enums']['delivery_status']
          message: string
          provider_message_id: string | null
          error: string | null
          created_at: string
          dedupe_key: string | null
        }
        Insert: {
          id?: string
          gym_id: string
          source_kind: Database['public']['Enums']['delivery_source']
          announcement_id?: string | null
          automation_rule_id?: string | null
          label?: string
          recipient_count?: number
          channel: Database['public']['Enums']['notification_channel']
          status: Database['public']['Enums']['delivery_status']
          message?: string
          provider_message_id?: string | null
          error?: string | null
          created_at?: string
          dedupe_key?: string | null
        }
        Update: {
          id?: string
          gym_id?: string
          source_kind?: Database['public']['Enums']['delivery_source']
          announcement_id?: string | null
          automation_rule_id?: string | null
          label?: string
          recipient_count?: number
          channel?: Database['public']['Enums']['notification_channel']
          status?: Database['public']['Enums']['delivery_status']
          message?: string
          provider_message_id?: string | null
          error?: string | null
          created_at?: string
          dedupe_key?: string | null
        }
        Relationships: []
      }
      notification_reads: {
        Row: {
          member_id: string
          gym_id: string
          notification_key: string
          read_at: string
        }
        Insert: {
          member_id?: string
          gym_id?: string
          notification_key: string
          read_at?: string
        }
        Update: {
          member_id?: string
          gym_id?: string
          notification_key?: string
          read_at?: string
        }
        Relationships: []
      }
      nutrition_log_entries: {
        Row: {
          id: string
          gym_id: string
          member_id: string
          entry_date: string
          meal: Database['public']['Enums']['meal_type']
          food_id: string
          servings: number
          logged_at: string
          planned_item_id: string | null
        }
        Insert: {
          id?: string
          gym_id?: string
          member_id?: string
          entry_date: string
          meal: Database['public']['Enums']['meal_type']
          food_id: string
          servings: number
          logged_at?: string
          planned_item_id?: string | null
        }
        Update: {
          id?: string
          gym_id?: string
          member_id?: string
          entry_date?: string
          meal?: Database['public']['Enums']['meal_type']
          food_id?: string
          servings?: number
          logged_at?: string
          planned_item_id?: string | null
        }
        Relationships: []
      }
      nutrition_targets: {
        Row: {
          member_id: string
          gym_id: string
          calories: number
          protein_grams: number
          carbs_grams: number
          fat_grams: number
          water_millilitres: number
          source: Database['public']['Enums']['target_source']
          updated_at: string
        }
        Insert: {
          member_id?: string
          gym_id?: string
          calories: number
          protein_grams: number
          carbs_grams: number
          fat_grams: number
          water_millilitres?: number
          source?: Database['public']['Enums']['target_source']
          updated_at?: string
        }
        Update: {
          member_id?: string
          gym_id?: string
          calories?: number
          protein_grams?: number
          carbs_grams?: number
          fat_grams?: number
          water_millilitres?: number
          source?: Database['public']['Enums']['target_source']
          updated_at?: string
        }
        Relationships: []
      }
      nutrition_templates: {
        Row: {
          id: string
          gym_id: string
          name: string
          description: string
          calories: number
          protein_grams: number
          carbs_grams: number
          fat_grams: number
          meals: Json
          is_demo: boolean
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          gym_id: string
          name: string
          description?: string
          calories: number
          protein_grams?: number
          carbs_grams?: number
          fat_grams?: number
          meals?: Json
          is_demo?: boolean
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          gym_id?: string
          name?: string
          description?: string
          calories?: number
          protein_grams?: number
          carbs_grams?: number
          fat_grams?: number
          meals?: Json
          is_demo?: boolean
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      payment_proofs: {
        Row: {
          payment_id: string
          gym_id: string
          member_id: string
          storage_path: string | null
          file_name: string
          claimed_reference: string
          uploaded_at: string
          is_mock: boolean
        }
        Insert: {
          payment_id: string
          gym_id: string
          member_id: string
          storage_path?: string | null
          file_name?: string
          claimed_reference?: string
          uploaded_at?: string
          is_mock?: boolean
        }
        Update: {
          payment_id?: string
          gym_id?: string
          member_id?: string
          storage_path?: string | null
          file_name?: string
          claimed_reference?: string
          uploaded_at?: string
          is_mock?: boolean
        }
        Relationships: []
      }
      payment_reviews: {
        Row: {
          payment_id: string
          gym_id: string
          member_id: string
          decision: Database['public']['Enums']['review_decision']
          reviewed_by: string | null
          reviewed_at: string
          settlement_verified: boolean
          reason: string
        }
        Insert: {
          payment_id: string
          gym_id: string
          member_id: string
          decision: Database['public']['Enums']['review_decision']
          reviewed_by?: string | null
          reviewed_at?: string
          settlement_verified: boolean
          reason?: string
        }
        Update: {
          payment_id?: string
          gym_id?: string
          member_id?: string
          decision?: Database['public']['Enums']['review_decision']
          reviewed_by?: string | null
          reviewed_at?: string
          settlement_verified?: boolean
          reason?: string
        }
        Relationships: []
      }
      payments: {
        Row: {
          id: string
          gym_id: string
          member_id: string
          membership_id: string
          amount_minor: number
          currency: string
          method: Database['public']['Enums']['payment_method']
          channel: Database['public']['Enums']['payment_channel']
          status: Database['public']['Enums']['payment_status']
          paid_at: string | null
          receipt_number: string | null
          transaction_reference: string
          recorded_by: Database['public']['Enums']['payment_recorder']
          is_simulation: boolean
          notes: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          gym_id: string
          member_id: string
          membership_id: string
          amount_minor: number
          currency: string
          method: Database['public']['Enums']['payment_method']
          channel: Database['public']['Enums']['payment_channel']
          status: Database['public']['Enums']['payment_status']
          paid_at?: string | null
          receipt_number?: string | null
          transaction_reference?: string
          recorded_by: Database['public']['Enums']['payment_recorder']
          is_simulation?: boolean
          notes?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          gym_id?: string
          member_id?: string
          membership_id?: string
          amount_minor?: number
          currency?: string
          method?: Database['public']['Enums']['payment_method']
          channel?: Database['public']['Enums']['payment_channel']
          status?: Database['public']['Enums']['payment_status']
          paid_at?: string | null
          receipt_number?: string | null
          transaction_reference?: string
          recorded_by?: Database['public']['Enums']['payment_recorder']
          is_simulation?: boolean
          notes?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      planned_meal_items: {
        Row: {
          id: string
          member_id: string
          planned_meal_id: string
          position: number
          food_id: string
          servings: number
        }
        Insert: {
          id?: string
          member_id?: string
          planned_meal_id: string
          position?: number
          food_id: string
          servings: number
        }
        Update: {
          id?: string
          member_id?: string
          planned_meal_id?: string
          position?: number
          food_id?: string
          servings?: number
        }
        Relationships: []
      }
      planned_meals: {
        Row: {
          id: string
          gym_id: string
          member_id: string
          plan_date: string
          meal: Database['public']['Enums']['meal_type']
          name: string
          source: Database['public']['Enums']['planned_source']
          created_at: string
        }
        Insert: {
          id?: string
          gym_id?: string
          member_id?: string
          plan_date: string
          meal: Database['public']['Enums']['meal_type']
          name?: string
          source?: Database['public']['Enums']['planned_source']
          created_at?: string
        }
        Update: {
          id?: string
          gym_id?: string
          member_id?: string
          plan_date?: string
          meal?: Database['public']['Enums']['meal_type']
          name?: string
          source?: Database['public']['Enums']['planned_source']
          created_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          id: string
          gym_id: string
          role: Database['public']['Enums']['app_role']
          member_id: string | null
          trainer_id: string | null
          display_name: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          gym_id: string
          role: Database['public']['Enums']['app_role']
          member_id?: string | null
          trainer_id?: string | null
          display_name?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          gym_id?: string
          role?: Database['public']['Enums']['app_role']
          member_id?: string | null
          trainer_id?: string | null
          display_name?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      progress_photos: {
        Row: {
          id: string
          gym_id: string
          member_id: string
          taken_on: string
          pose: Database['public']['Enums']['photo_pose']
          storage_path: string
          note: string
          created_at: string
        }
        Insert: {
          id?: string
          gym_id?: string
          member_id?: string
          taken_on: string
          pose: Database['public']['Enums']['photo_pose']
          storage_path: string
          note?: string
          created_at?: string
        }
        Update: {
          id?: string
          gym_id?: string
          member_id?: string
          taken_on?: string
          pose?: Database['public']['Enums']['photo_pose']
          storage_path?: string
          note?: string
          created_at?: string
        }
        Relationships: []
      }
      saved_meals: {
        Row: {
          id: string
          gym_id: string
          member_id: string | null
          name: string
          meal: Database['public']['Enums']['meal_type'] | null
          items: Json
          created_at: string
        }
        Insert: {
          id?: string
          gym_id?: string
          member_id?: string | null
          name: string
          meal?: Database['public']['Enums']['meal_type'] | null
          items?: Json
          created_at?: string
        }
        Update: {
          id?: string
          gym_id?: string
          member_id?: string | null
          name?: string
          meal?: Database['public']['Enums']['meal_type'] | null
          items?: Json
          created_at?: string
        }
        Relationships: []
      }
      session_exercises: {
        Row: {
          id: string
          member_id: string
          session_id: string
          position: number
          exercise_id: string
          rest_seconds: number
        }
        Insert: {
          id?: string
          member_id?: string
          session_id: string
          position: number
          exercise_id: string
          rest_seconds?: number
        }
        Update: {
          id?: string
          member_id?: string
          session_id?: string
          position?: number
          exercise_id?: string
          rest_seconds?: number
        }
        Relationships: []
      }
      session_sets: {
        Row: {
          id: string
          member_id: string
          session_exercise_id: string
          set_index: number
          reps: number | null
          weight_kg: number | null
          duration_minutes: number | null
          completed: boolean
        }
        Insert: {
          id?: string
          member_id?: string
          session_exercise_id: string
          set_index: number
          reps?: number | null
          weight_kg?: number | null
          duration_minutes?: number | null
          completed?: boolean
        }
        Update: {
          id?: string
          member_id?: string
          session_exercise_id?: string
          set_index?: number
          reps?: number | null
          weight_kg?: number | null
          duration_minutes?: number | null
          completed?: boolean
        }
        Relationships: []
      }
      template_assignments: {
        Row: {
          id: string
          gym_id: string
          member_id: string
          kind: Database['public']['Enums']['template_kind']
          workout_template_id: string | null
          nutrition_template_id: string | null
          trainer_id: string | null
          assigned_by: string | null
          assigned_at: string
        }
        Insert: {
          id?: string
          gym_id: string
          member_id: string
          kind: Database['public']['Enums']['template_kind']
          workout_template_id?: string | null
          nutrition_template_id?: string | null
          trainer_id?: string | null
          assigned_by?: string | null
          assigned_at?: string
        }
        Update: {
          id?: string
          gym_id?: string
          member_id?: string
          kind?: Database['public']['Enums']['template_kind']
          workout_template_id?: string | null
          nutrition_template_id?: string | null
          trainer_id?: string | null
          assigned_by?: string | null
          assigned_at?: string
        }
        Relationships: []
      }
      trainer_compensation: {
        Row: {
          trainer_id: string
          gym_id: string
          monthly_salary_minor: number
          currency: string
          updated_at: string
        }
        Insert: {
          trainer_id: string
          gym_id: string
          monthly_salary_minor: number
          currency: string
          updated_at?: string
        }
        Update: {
          trainer_id?: string
          gym_id?: string
          monthly_salary_minor?: number
          currency?: string
          updated_at?: string
        }
        Relationships: []
      }
      trainers: {
        Row: {
          id: string
          gym_id: string
          first_name: string
          last_name: string
          specialties: string[]
          bio: string
          phone: string
          email: string
          joined_on: string
          schedule: Json
          archived_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          gym_id: string
          first_name: string
          last_name?: string
          specialties?: string[]
          bio?: string
          phone?: string
          email?: string
          joined_on?: string
          schedule?: Json
          archived_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          gym_id?: string
          first_name?: string
          last_name?: string
          specialties?: string[]
          bio?: string
          phone?: string
          email?: string
          joined_on?: string
          schedule?: Json
          archived_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      water_log_entries: {
        Row: {
          id: string
          gym_id: string
          member_id: string
          entry_date: string
          millilitres: number
          logged_at: string
        }
        Insert: {
          id?: string
          gym_id?: string
          member_id?: string
          entry_date: string
          millilitres: number
          logged_at?: string
        }
        Update: {
          id?: string
          gym_id?: string
          member_id?: string
          entry_date?: string
          millilitres?: number
          logged_at?: string
        }
        Relationships: []
      }
      workout_routines: {
        Row: {
          id: string
          gym_id: string
          member_id: string
          name: string
          description: string
          source: Database['public']['Enums']['routine_source']
          trainer_id: string | null
          program_id: string | null
          scheduled_days: number[]
          exercises: Json
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          gym_id?: string
          member_id?: string
          name: string
          description?: string
          source?: Database['public']['Enums']['routine_source']
          trainer_id?: string | null
          program_id?: string | null
          scheduled_days?: number[]
          exercises?: Json
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          gym_id?: string
          member_id?: string
          name?: string
          description?: string
          source?: Database['public']['Enums']['routine_source']
          trainer_id?: string | null
          program_id?: string | null
          scheduled_days?: number[]
          exercises?: Json
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      workout_sessions: {
        Row: {
          id: string
          gym_id: string
          member_id: string
          routine_id: string | null
          name: string
          started_at: string
          completed_at: string | null
          notes: string
          paused_ms: number
          paused_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          gym_id?: string
          member_id?: string
          routine_id?: string | null
          name: string
          started_at?: string
          completed_at?: string | null
          notes?: string
          paused_ms?: number
          paused_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          gym_id?: string
          member_id?: string
          routine_id?: string | null
          name?: string
          started_at?: string
          completed_at?: string | null
          notes?: string
          paused_ms?: number
          paused_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      workout_templates: {
        Row: {
          id: string
          gym_id: string
          name: string
          description: string
          level: Database['public']['Enums']['difficulty']
          days: Json
          is_demo: boolean
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          gym_id: string
          name: string
          description?: string
          level?: Database['public']['Enums']['difficulty']
          days?: Json
          is_demo?: boolean
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          gym_id?: string
          name?: string
          description?: string
          level?: Database['public']['Enums']['difficulty']
          days?: Json
          is_demo?: boolean
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: { [_ in never]: never }
    Functions: {
      apply_nutrition_template: {
        Args: { p_template_id: string; p_dates: string[] }
        Returns: number
      }
      approve_payment: {
        Args: { p_payment_id: string; p_settlement_verified: boolean; p_note?: string }
        Returns: Database['public']['Tables']['payments']['Row']
      }
      cancel_renewal: {
        Args: { p_membership_id: string }
        Returns: undefined
      }
      check_in_member: {
        Args: { p_member_id: string; p_method?: Database['public']['Enums']['check_in_method'] }
        Returns: Database['public']['Tables']['attendance']['Row']
      }
      check_in_with_token: {
        Args: { p_token: string }
        Returns: Database['public']['Tables']['attendance']['Row']
      }
      claim_member_account: {
        Args: Record<PropertyKey, never>
        Returns: Database['public']['Tables']['profiles']['Row']
      }
      finish_workout_session: {
        Args: { p_session_id: string; p_notes?: string }
        Returns: Database['public']['Tables']['workout_sessions']['Row']
      }
      issue_check_in_token: {
        Args: Record<PropertyKey, never>
        Returns: { token: string; expires_at: string }[]
      }
      log_planned_meals: {
        Args: { p_planned_meal_ids: string[] }
        Returns: { added: number; skipped: number }[]
      }
      record_payment: {
        Args: { p_membership_id: string; p_amount_minor: number; p_method: Database['public']['Enums']['payment_method']; p_reference: string; p_settlement_verified: boolean; p_notes?: string }
        Returns: Database['public']['Tables']['payments']['Row']
      }
      reject_payment: {
        Args: { p_payment_id: string; p_reason: string }
        Returns: Database['public']['Tables']['payments']['Row']
      }
      replace_session_exercises: {
        Args: { p_session_id: string; p_exercises: Json }
        Returns: undefined
      }
      request_renewal: {
        Args: { p_plan_id: string }
        Returns: Database['public']['Tables']['memberships']['Row']
      }
      run_automations_now: {
        Args: { p_rule_id?: string }
        Returns: number
      }
      set_fitness_sharing: {
        Args: { p_share: boolean }
        Returns: undefined
      }
      submit_manual_payment: {
        Args: { p_membership_id: string; p_method: Database['public']['Enums']['payment_method']; p_reference: string; p_proof_path?: string; p_proof_file_name?: string }
        Returns: Database['public']['Tables']['payments']['Row']
      }
      update_my_contact: {
        Args: { p_email: string; p_phone: string; p_emergency_name: string; p_emergency_phone: string }
        Returns: undefined
      }
      update_my_goal: {
        Args: { p_goal: Database['public']['Enums']['fitness_goal'] }
        Returns: undefined
      }
    }
    Enums: {
      activity_level: 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active'
      announcement_audience: 'all' | 'active_members' | 'expiring_members' | 'trainers'
      announcement_status: 'draft' | 'published'
      app_role: 'owner' | 'staff' | 'trainer' | 'member'
      assistant_role: 'user' | 'assistant'
      automation_kind: 'membership_expiry' | 'overdue_payment' | 'welcome' | 'periodic_report' | 'inactive_member'
      check_in_method: 'manual' | 'qr'
      cuisine: 'indian' | 'international'
      delivery_source: 'announcement' | 'automation'
      delivery_status: 'simulated' | 'not_connected' | 'disabled' | 'queued' | 'sent' | 'failed'
      diet_preference: 'any' | 'vegan' | 'vegetarian' | 'eggetarian' | 'non_vegetarian'
      diet_type: 'vegan' | 'vegetarian' | 'eggetarian' | 'non_vegetarian'
      difficulty: 'beginner' | 'intermediate' | 'advanced'
      equipment: 'barbell' | 'dumbbell' | 'machine' | 'cable' | 'kettlebell' | 'bodyweight' | 'band' | 'cardio_machine'
      exercise_tracking: 'weight_reps' | 'reps' | 'duration'
      expense_category: 'rent' | 'salaries' | 'utilities' | 'equipment' | 'maintenance' | 'marketing' | 'other'
      fitness_goal: 'lose_weight' | 'build_muscle' | 'improve_endurance' | 'general_fitness'
      food_category: 'grains' | 'pulses' | 'dairy' | 'eggs_meat_fish' | 'protein' | 'vegetables' | 'fruits' | 'nuts_seeds' | 'meals' | 'snacks' | 'beverages' | 'other'
      food_source: 'starter' | 'licensed' | 'gym' | 'custom'
      gender: 'female' | 'male' | 'other' | 'undisclosed'
      meal_type: 'breakfast' | 'lunch' | 'snack' | 'dinner'
      membership_kind: 'new' | 'renewal'
      muscle_group: 'chest' | 'back' | 'shoulders' | 'biceps' | 'triceps' | 'legs' | 'glutes' | 'core' | 'full_body' | 'cardio' | 'mobility'
      notification_channel: 'in_app' | 'push' | 'whatsapp'
      payment_channel: 'cash' | 'manual_transfer' | 'gateway'
      payment_method: 'cash' | 'upi' | 'bank_transfer' | 'card' | 'wallet'
      payment_recorder: 'owner' | 'member' | 'gateway'
      payment_status: 'pending' | 'under_review' | 'paid' | 'rejected' | 'failed'
      photo_pose: 'front' | 'side' | 'back'
      planned_source: 'member' | 'trainer'
      report_frequency: 'weekly' | 'monthly' | 'daily'
      review_decision: 'approved' | 'rejected'
      routine_source: 'member' | 'trainer' | 'program'
      target_source: 'member' | 'trainer' | 'calculator'
      template_kind: 'workout' | 'nutrition'
    }
    CompositeTypes: { [_ in never]: never }
  }
}

type PublicSchema = Database['public']
export type Tables<T extends keyof PublicSchema['Tables']> = PublicSchema['Tables'][T]['Row']
export type TablesInsert<T extends keyof PublicSchema['Tables']> = PublicSchema['Tables'][T]['Insert']
export type TablesUpdate<T extends keyof PublicSchema['Tables']> = PublicSchema['Tables'][T]['Update']
export type Enums<T extends keyof PublicSchema['Enums']> = PublicSchema['Enums'][T]
