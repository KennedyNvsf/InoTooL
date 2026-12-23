export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  public: {
    Tables: {
      app_devices: {
        Row: {
          device_key: string
          first_seen_at: string
          id: string
          is_shared: boolean
          last_seen_at: string
          os: string | null
          profile_id: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          device_key: string
          first_seen_at?: string
          id?: string
          is_shared?: boolean
          last_seen_at?: string
          os?: string | null
          profile_id: string
          user_agent?: string | null
        }
        Update: {
          device_key?: string
          first_seen_at?: string
          id?: string
          is_shared?: boolean
          last_seen_at?: string
          os?: string | null
          profile_id?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'app_devices_profile_id_fkey'
            columns: ['profile_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      app_sessions: {
        Row: {
          created_at: string
          device_id: string
          id: string
          is_shared: boolean
          last_seen_at: string
          profile_id: string
          revoked_at: string | null
          revoked_reason: Database['public']['Enums']['session_revoked_reason'] | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_id: string
          id?: string
          is_shared?: boolean
          last_seen_at?: string
          profile_id: string
          revoked_at?: string | null
          revoked_reason?: Database['public']['Enums']['session_revoked_reason'] | null
        }
        Update: {
          created_at?: string
          device_id?: string
          id?: string
          is_shared?: boolean
          last_seen_at?: string
          profile_id?: string
          revoked_at?: string | null
          revoked_reason?: Database['public']['Enums']['session_revoked_reason'] | null
        }
        Relationships: [
          {
            foreignKeyName: 'app_sessions_device_id_fkey'
            columns: ['device_id']
            isOneToOne: false
            referencedRelation: 'app_devices'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'app_sessions_profile_id_fkey'
            columns: ['profile_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      guide_plans: {
        Row: {
          guide_id: string
          plan_id: string
          template_id: string
        }
        ComputedFields: never
        Insert: {
          guide_id: string
          plan_id: string
          template_id: string
        }
        Update: {
          guide_id?: string
          plan_id?: string
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'guide_plans_guide_fkey'
            columns: ['guide_id', 'template_id']
            isOneToOne: false
            referencedRelation: 'guides'
            referencedColumns: ['id', 'template_id']
          },
          {
            foreignKeyName: 'guide_plans_plan_fkey'
            columns: ['plan_id', 'template_id']
            isOneToOne: false
            referencedRelation: 'plans'
            referencedColumns: ['id', 'template_id']
          },
        ]
      }
      guides: {
        Row: {
          created_at: string
          created_by: string | null
          file_name: string | null
          file_size: number | null
          id: string
          position: number
          storage_path: string | null
          template_id: string
          title: string
          updated_at: string
          youtube_url: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          file_name?: string | null
          file_size?: number | null
          id?: string
          position?: number
          storage_path?: string | null
          template_id: string
          title: string
          updated_at?: string
          youtube_url?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          file_name?: string | null
          file_size?: number | null
          id?: string
          position?: number
          storage_path?: string | null
          template_id?: string
          title?: string
          updated_at?: string
          youtube_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'guides_created_by_fkey'
            columns: ['created_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'guides_template_id_fkey'
            columns: ['template_id']
            isOneToOne: false
            referencedRelation: 'machine_templates'
            referencedColumns: ['id']
          },
        ]
      }
      hour_readings: {
        Row: {
          created_at: string
          external_id: string | null
          id: string
          log_id: string | null
          machine_id: string
          read_at: string
          reading: number
          recorded_by: string | null
          source: Database['public']['Enums']['hour_reading_source']
          voided_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          external_id?: string | null
          id?: string
          log_id?: string | null
          machine_id: string
          read_at: string
          reading: number
          recorded_by?: string | null
          source?: Database['public']['Enums']['hour_reading_source']
          voided_at?: string | null
        }
        Update: {
          created_at?: string
          external_id?: string | null
          id?: string
          log_id?: string | null
          machine_id?: string
          read_at?: string
          reading?: number
          recorded_by?: string | null
          source?: Database['public']['Enums']['hour_reading_source']
          voided_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'hour_readings_log_fkey'
            columns: ['log_id']
            isOneToOne: false
            referencedRelation: 'logs_to_review'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'hour_readings_log_fkey'
            columns: ['log_id']
            isOneToOne: false
            referencedRelation: 'maintenance_logs'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'hour_readings_machine_id_fkey'
            columns: ['machine_id']
            isOneToOne: false
            referencedRelation: 'machines'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'hour_readings_recorded_by_fkey'
            columns: ['recorded_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      log_revisions: {
        Row: {
          author_id: string
          created_at: string
          id: string
          log_id: string
          previous_duration_minutes: number | null
          previous_notes: string | null
          previous_values: NonNullable<Json>
          reason: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          created_at?: string
          id?: string
          log_id: string
          previous_duration_minutes?: number | null
          previous_notes?: string | null
          previous_values: NonNullable<Json>
          reason: string
        }
        Update: {
          author_id?: string
          created_at?: string
          id?: string
          log_id?: string
          previous_duration_minutes?: number | null
          previous_notes?: string | null
          previous_values?: NonNullable<Json>
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: 'log_revisions_author_id_fkey'
            columns: ['author_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'log_revisions_log_id_fkey'
            columns: ['log_id']
            isOneToOne: false
            referencedRelation: 'logs_to_review'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'log_revisions_log_id_fkey'
            columns: ['log_id']
            isOneToOne: false
            referencedRelation: 'maintenance_logs'
            referencedColumns: ['id']
          },
        ]
      }
      machine_notes: {
        Row: {
          author_id: string | null
          body: string
          created_at: string
          done_at: string | null
          id: string
          machine_id: string
          remind_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body: string
          created_at?: string
          done_at?: string | null
          id?: string
          machine_id: string
          remind_at?: string | null
          updated_at?: string
        }
        Update: {
          author_id?: string | null
          body?: string
          created_at?: string
          done_at?: string | null
          id?: string
          machine_id?: string
          remind_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'machine_notes_author_id_fkey'
            columns: ['author_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'machine_notes_machine_id_fkey'
            columns: ['machine_id']
            isOneToOne: false
            referencedRelation: 'machines'
            referencedColumns: ['id']
          },
        ]
      }
      machine_templates: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          model_name: string
          sector_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          model_name: string
          sector_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          model_name?: string
          sector_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'machine_templates_created_by_fkey'
            columns: ['created_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'machine_templates_sector_id_fkey'
            columns: ['sector_id']
            isOneToOne: false
            referencedRelation: 'sectors'
            referencedColumns: ['id']
          },
        ]
      }
      machines: {
        Row: {
          archived_at: string | null
          archived_by: string | null
          created_at: string
          created_by: string | null
          external_key: string
          id: string
          is_active: boolean
          name: string
          position: number
          sector_id: string
          template_id: string
          updated_at: string
          working_area_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          archived_by?: string | null
          created_at?: string
          created_by?: string | null
          external_key?: string
          id?: string
          is_active?: boolean
          name: string
          position?: number
          sector_id: string
          template_id: string
          updated_at?: string
          working_area_id: string
        }
        Update: {
          archived_at?: string | null
          archived_by?: string | null
          created_at?: string
          created_by?: string | null
          external_key?: string
          id?: string
          is_active?: boolean
          name?: string
          position?: number
          sector_id?: string
          template_id?: string
          updated_at?: string
          working_area_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'machines_archived_by_fkey'
            columns: ['archived_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'machines_area_in_sector_fkey'
            columns: ['sector_id', 'working_area_id']
            isOneToOne: false
            referencedRelation: 'sector_areas'
            referencedColumns: ['sector_id', 'working_area_id']
          },
          {
            foreignKeyName: 'machines_created_by_fkey'
            columns: ['created_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'machines_sector_id_fkey'
            columns: ['sector_id']
            isOneToOne: false
            referencedRelation: 'sectors'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'machines_template_in_sector_fkey'
            columns: ['template_id', 'sector_id']
            isOneToOne: false
            referencedRelation: 'machine_templates'
            referencedColumns: ['id', 'sector_id']
          },
          {
            foreignKeyName: 'machines_working_area_id_fkey'
            columns: ['working_area_id']
            isOneToOne: false
            referencedRelation: 'working_areas'
            referencedColumns: ['id']
          },
        ]
      }
      maintenance_logs: {
        Row: {
          app_session_id: string | null
          author_id: string
          duration_minutes: number | null
          hours_reading: number | null
          id: string
          is_extra: boolean
          machine_id: string
          notes: string | null
          plan_id: string
          received_at: string
          recorded_at: string
          reviewed_at: string | null
          reviewed_by: string | null
          task_id: string | null
          template_version_id: string
          updated_at: string
          values: NonNullable<Json>
          void_reason: string | null
          voided_at: string | null
          voided_by: string | null
        }
        ComputedFields: never
        Insert: {
          app_session_id?: string | null
          author_id: string
          duration_minutes?: number | null
          hours_reading?: number | null
          id: string
          is_extra?: boolean
          machine_id: string
          notes?: string | null
          plan_id: string
          received_at?: string
          recorded_at: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          task_id?: string | null
          template_version_id: string
          updated_at?: string
          values?: NonNullable<Json>
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Update: {
          app_session_id?: string | null
          author_id?: string
          duration_minutes?: number | null
          hours_reading?: number | null
          id?: string
          is_extra?: boolean
          machine_id?: string
          notes?: string | null
          plan_id?: string
          received_at?: string
          recorded_at?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          task_id?: string | null
          template_version_id?: string
          updated_at?: string
          values?: NonNullable<Json>
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'maintenance_logs_app_session_id_fkey'
            columns: ['app_session_id']
            isOneToOne: false
            referencedRelation: 'app_sessions'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'maintenance_logs_author_id_fkey'
            columns: ['author_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'maintenance_logs_machine_id_fkey'
            columns: ['machine_id']
            isOneToOne: false
            referencedRelation: 'machines'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'maintenance_logs_plan_id_fkey'
            columns: ['plan_id']
            isOneToOne: false
            referencedRelation: 'plans'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'maintenance_logs_reviewed_by_fkey'
            columns: ['reviewed_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'maintenance_logs_task_id_fkey'
            columns: ['task_id']
            isOneToOne: false
            referencedRelation: 'tasks'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'maintenance_logs_template_version_id_fkey'
            columns: ['template_version_id']
            isOneToOne: false
            referencedRelation: 'template_versions'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'maintenance_logs_voided_by_fkey'
            columns: ['voided_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      not_me_links: {
        Row: {
          browser: string
          created_at: string
          expires_at: string
          id: string
          profile_id: string
          session_id: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          browser: string
          created_at?: string
          expires_at: string
          id?: string
          profile_id: string
          session_id: string
          used_at?: string | null
        }
        Update: {
          browser?: string
          created_at?: string
          expires_at?: string
          id?: string
          profile_id?: string
          session_id?: string
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'not_me_links_profile_id_fkey'
            columns: ['profile_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'not_me_links_session_id_fkey'
            columns: ['session_id']
            isOneToOne: false
            referencedRelation: 'app_sessions'
            referencedColumns: ['id']
          },
        ]
      }
      notification_prefs: {
        Row: {
          email_enabled: boolean
          profile_id: string
          push_enabled: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          email_enabled?: boolean
          profile_id: string
          push_enabled?: boolean
          updated_at?: string
        }
        Update: {
          email_enabled?: boolean
          profile_id?: string
          push_enabled?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'notification_prefs_profile_id_fkey'
            columns: ['profile_id']
            isOneToOne: true
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      notifications: {
        Row: {
          attempts: number
          channel: Database['public']['Enums']['notification_channel']
          claimed_at: string | null
          created_at: string
          dedupe_key: string
          event: string
          id: string
          last_error: string | null
          next_attempt_at: string
          payload: NonNullable<Json>
          provider_message_id: string | null
          recipient_id: string
          sent_at: string | null
          status: Database['public']['Enums']['notification_status']
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          channel?: Database['public']['Enums']['notification_channel']
          claimed_at?: string | null
          created_at?: string
          dedupe_key: string
          event: string
          id?: string
          last_error?: string | null
          next_attempt_at?: string
          payload?: NonNullable<Json>
          provider_message_id?: string | null
          recipient_id: string
          sent_at?: string | null
          status?: Database['public']['Enums']['notification_status']
          updated_at?: string
        }
        Update: {
          attempts?: number
          channel?: Database['public']['Enums']['notification_channel']
          claimed_at?: string | null
          created_at?: string
          dedupe_key?: string
          event?: string
          id?: string
          last_error?: string | null
          next_attempt_at?: string
          payload?: NonNullable<Json>
          provider_message_id?: string | null
          recipient_id?: string
          sent_at?: string | null
          status?: Database['public']['Enums']['notification_status']
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'notifications_recipient_id_fkey'
            columns: ['recipient_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      plans: {
        Row: {
          created_at: string
          id: string
          interval_days: number | null
          interval_hours: number | null
          is_active: boolean
          name: string
          position: number
          template_id: string
          updated_at: string
          warn_days: number | null
          warn_hours: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          interval_days?: number | null
          interval_hours?: number | null
          is_active?: boolean
          name: string
          position?: number
          template_id: string
          updated_at?: string
          warn_days?: number | null
          warn_hours?: number | null
        }
        Update: {
          created_at?: string
          id?: string
          interval_days?: number | null
          interval_hours?: number | null
          is_active?: boolean
          name?: string
          position?: number
          template_id?: string
          updated_at?: string
          warn_days?: number | null
          warn_hours?: number | null
        }
        Relationships: [
          {
            foreignKeyName: 'plans_template_id_fkey'
            columns: ['template_id']
            isOneToOne: false
            referencedRelation: 'machine_templates'
            referencedColumns: ['id']
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          created_by: string | null
          email: string
          first_signed_in_at: string | null
          full_name: string
          id: string
          is_active: boolean
          locale: Database['public']['Enums']['app_locale']
          onboarded_at: string | null
          role: Database['public']['Enums']['app_role']
          updated_at: string
          work_id_hash: string
          work_id_last4: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          email: string
          first_signed_in_at?: string | null
          full_name: string
          id: string
          is_active?: boolean
          locale?: Database['public']['Enums']['app_locale']
          onboarded_at?: string | null
          role?: Database['public']['Enums']['app_role']
          updated_at?: string
          work_id_hash: string
          work_id_last4: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          email?: string
          first_signed_in_at?: string | null
          full_name?: string
          id?: string
          is_active?: boolean
          locale?: Database['public']['Enums']['app_locale']
          onboarded_at?: string | null
          role?: Database['public']['Enums']['app_role']
          updated_at?: string
          work_id_hash?: string
          work_id_last4?: string
        }
        Relationships: [
          {
            foreignKeyName: 'profiles_created_by_fkey'
            columns: ['created_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          last_used_at: string | null
          p256dh: string
          profile_id: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          last_used_at?: string | null
          p256dh: string
          profile_id: string
          user_agent?: string | null
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          last_used_at?: string | null
          p256dh?: string
          profile_id?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'push_subscriptions_profile_id_fkey'
            columns: ['profile_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      sector_access: {
        Row: {
          granted_at: string
          granted_by: string | null
          profile_id: string
          sector_id: string
        }
        ComputedFields: never
        Insert: {
          granted_at?: string
          granted_by?: string | null
          profile_id: string
          sector_id: string
        }
        Update: {
          granted_at?: string
          granted_by?: string | null
          profile_id?: string
          sector_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'sector_access_granted_by_fkey'
            columns: ['granted_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'sector_access_profile_id_fkey'
            columns: ['profile_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'sector_access_sector_id_fkey'
            columns: ['sector_id']
            isOneToOne: false
            referencedRelation: 'sectors'
            referencedColumns: ['id']
          },
        ]
      }
      sector_areas: {
        Row: {
          created_at: string
          position: number
          sector_id: string
          working_area_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          position?: number
          sector_id: string
          working_area_id: string
        }
        Update: {
          created_at?: string
          position?: number
          sector_id?: string
          working_area_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'sector_areas_sector_id_fkey'
            columns: ['sector_id']
            isOneToOne: false
            referencedRelation: 'sectors'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'sector_areas_working_area_id_fkey'
            columns: ['working_area_id']
            isOneToOne: false
            referencedRelation: 'working_areas'
            referencedColumns: ['id']
          },
        ]
      }
      sectors: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          name: string
          position: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          position?: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: 'sectors_created_by_fkey'
            columns: ['created_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
      sign_in_attempts: {
        Row: {
          created_at: string
          email_normalised: string
          id: number
          ip_hash: string
          succeeded: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email_normalised: string
          id?: never
          ip_hash: string
          succeeded: boolean
        }
        Update: {
          created_at?: string
          email_normalised?: string
          id?: never
          ip_hash?: string
          succeeded?: boolean
        }
        Relationships: []
      }
      tasks: {
        Row: {
          assigned_at: string | null
          assigned_by: string | null
          assigned_to: string | null
          assignment_note: string | null
          closed_at: string | null
          created_at: string
          cycle_start_at: string
          cycle_start_hours: number | null
          done_log_id: string | null
          due_at: string | null
          due_hours: number | null
          hours_reached_at: string | null
          id: string
          machine_id: string
          plan_id: string
          status: Database['public']['Enums']['task_status']
          updated_at: string
          warn_at: string | null
          warn_hours: number | null
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string | null
          assigned_by?: string | null
          assigned_to?: string | null
          assignment_note?: string | null
          closed_at?: string | null
          created_at?: string
          cycle_start_at: string
          cycle_start_hours?: number | null
          done_log_id?: string | null
          due_at?: string | null
          due_hours?: number | null
          hours_reached_at?: string | null
          id?: string
          machine_id: string
          plan_id: string
          status?: Database['public']['Enums']['task_status']
          updated_at?: string
          warn_at?: string | null
          warn_hours?: number | null
        }
        Update: {
          assigned_at?: string | null
          assigned_by?: string | null
          assigned_to?: string | null
          assignment_note?: string | null
          closed_at?: string | null
          created_at?: string
          cycle_start_at?: string
          cycle_start_hours?: number | null
          done_log_id?: string | null
          due_at?: string | null
          due_hours?: number | null
          hours_reached_at?: string | null
          id?: string
          machine_id?: string
          plan_id?: string
          status?: Database['public']['Enums']['task_status']
          updated_at?: string
          warn_at?: string | null
          warn_hours?: number | null
        }
        Relationships: [
          {
            foreignKeyName: 'tasks_assigned_by_fkey'
            columns: ['assigned_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'tasks_assigned_to_fkey'
            columns: ['assigned_to']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'tasks_done_log_fkey'
            columns: ['done_log_id']
            isOneToOne: false
            referencedRelation: 'logs_to_review'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'tasks_done_log_fkey'
            columns: ['done_log_id']
            isOneToOne: false
            referencedRelation: 'maintenance_logs'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'tasks_machine_id_fkey'
            columns: ['machine_id']
            isOneToOne: false
            referencedRelation: 'machines'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'tasks_plan_id_fkey'
            columns: ['plan_id']
            isOneToOne: false
            referencedRelation: 'plans'
            referencedColumns: ['id']
          },
        ]
      }
      template_versions: {
        Row: {
          created_at: string
          created_by: string | null
          fields: NonNullable<Json>
          id: string
          template_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          fields: NonNullable<Json>
          id?: string
          template_id: string
          version: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          fields?: NonNullable<Json>
          id?: string
          template_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: 'template_versions_created_by_fkey'
            columns: ['created_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'template_versions_template_id_fkey'
            columns: ['template_id']
            isOneToOne: false
            referencedRelation: 'machine_templates'
            referencedColumns: ['id']
          },
        ]
      }
      working_areas: {
        Row: {
          created_at: string
          id: string
          name: string
          position: number
          short_code: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          position?: number
          short_code: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          position?: number
          short_code?: string
        }
        Relationships: []
      }
    }
    Views: {
      logs_to_review: {
        Row: {
          app_session_id: string | null
          author_id: string
          id: string
          machine_id: string
          plan_id: string
          reason: string | null
          received_at: string
          recorded_at: string
          task_id: string | null
        }
        ComputedFields: never
        Insert: {
          app_session_id?: string | null
          author_id?: string | null
          id?: string | null
          machine_id?: string | null
          plan_id?: string | null
          reason?: never
          received_at?: string | null
          recorded_at?: string | null
          task_id?: string | null
        }
        Update: {
          app_session_id?: string | null
          author_id?: string | null
          id?: string | null
          machine_id?: string | null
          plan_id?: string | null
          reason?: never
          received_at?: string | null
          recorded_at?: string | null
          task_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'maintenance_logs_app_session_id_fkey'
            columns: ['app_session_id']
            isOneToOne: false
            referencedRelation: 'app_sessions'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'maintenance_logs_author_id_fkey'
            columns: ['author_id']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'maintenance_logs_machine_id_fkey'
            columns: ['machine_id']
            isOneToOne: false
            referencedRelation: 'machines'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'maintenance_logs_plan_id_fkey'
            columns: ['plan_id']
            isOneToOne: false
            referencedRelation: 'plans'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'maintenance_logs_task_id_fkey'
            columns: ['task_id']
            isOneToOne: false
            referencedRelation: 'tasks'
            referencedColumns: ['id']
          },
        ]
      }
    }
    Functions: {
      archive_machine: { Args: { p_machine_id: string }; Returns: undefined }
      assign_task: {
        Args: { p_assignee: string; p_note?: string; p_task_id: string }
        Returns: undefined
      }
      can_delete_machine: { Args: { p_machine_id: string }; Returns: boolean }
      claim_notifications: {
        Args: { p_lease?: string; p_limit?: number; p_max_attempts?: number }
        Returns: {
          attempts: number
          channel: Database['public']['Enums']['notification_channel']
          event: string
          id: string
          payload: Json
          recipient_active: boolean
          recipient_email: string
          recipient_id: string
          recipient_locale: Database['public']['Enums']['app_locale']
          recipient_name: string
        }[]
      }
      complete_first_access: { Args: { p_email_enabled: boolean }; Returns: undefined }
      complete_notification: {
        Args: { p_id: string; p_provider_message_id: string }
        Returns: boolean
      }
      correct_log: {
        Args: {
          p_duration_minutes?: number
          p_log_id: string
          p_notes?: string
          p_reason: string
          p_values: Json
        }
        Returns: undefined
      }
      create_machine: {
        Args: {
          p_area_id: string
          p_hours?: number
          p_name: string
          p_sector_id: string
          p_starts?: Json
          p_template_id: string
        }
        Returns: string
      }
      create_not_me_link: {
        Args: { p_browser: string; p_session_id: string; p_ttl?: string }
        Returns: string
      }
      create_profile: {
        Args: {
          p_email: string
          p_full_name: string
          p_id: string
          p_role: Database['public']['Enums']['app_role']
          p_work_id: string
        }
        Returns: string
      }
      delete_machine: { Args: { p_machine_id: string }; Returns: undefined }
      end_other_sessions: { Args: { p_keep_session: string }; Returns: number }
      enqueue_notification: {
        Args: {
          p_channel?: Database['public']['Enums']['notification_channel']
          p_dedupe_key: string
          p_event: string
          p_payload?: Json
          p_recipient_id: string
        }
        Returns: string
      }
      fail_notification: {
        Args: { p_error: string; p_id: string; p_retry_at?: string }
        Returns: boolean
      }
      machine_health: {
        Args: { p_machine_ids?: string[] }
        Returns: {
          health: string
          machine_id: string
          next_due_at: string
          open_tasks: number
        }[]
      }
      mark_log_reviewed: { Args: { p_log_id: string }; Returns: undefined }
      open_app_session: {
        Args: {
          p_device_key: string
          p_is_shared: boolean
          p_os: string
          p_profile_id: string
          p_user_agent: string
        }
        Returns: {
          device_id: string
          is_first_sign_in: boolean
          is_new_device: boolean
          session_id: string
        }[]
      }
      publish_template_version: {
        Args: { p_fields: Json; p_template_id: string }
        Returns: {
          version: number
          version_id: string
        }[]
      }
      record_hours_reading: {
        Args: { p_machine_id: string; p_read_at?: string; p_reading: number }
        Returns: string
      }
      remove_push_subscription: { Args: { p_endpoint: string }; Returns: undefined }
      restore_machine: { Args: { p_machine_id: string }; Returns: undefined }
      save_push_subscription: {
        Args: { p_auth: string; p_endpoint: string; p_p256dh: string; p_user_agent?: string }
        Returns: undefined
      }
      submit_log: {
        Args: {
          p_app_session_id?: string
          p_duration_minutes?: number
          p_hours?: number
          p_id: string
          p_notes?: string
          p_recorded_at: string
          p_task_id: string
          p_template_version_id: string
          p_values: Json
        }
        Returns: {
          log_id: string
          next_task_id: string
          outcome: string
        }[]
      }
      team_create_profile: {
        Args: {
          p_email: string
          p_full_name: string
          p_id: string
          p_role: Database['public']['Enums']['app_role']
          p_work_id: string
        }
        Returns: string
      }
      team_set_active: { Args: { p_active: boolean; p_id: string }; Returns: undefined }
      team_update_person: {
        Args: { p_full_name: string; p_id: string; p_role: Database['public']['Enums']['app_role'] }
        Returns: undefined
      }
      touch_app_session: { Args: { p_idle?: string; p_session_id: string }; Returns: string }
      use_not_me_link: {
        Args: { p_link_id: string }
        Returns: {
          outcome: string
          profile_id: string
          revoked_sessions: number
          team_lead_name: string
        }[]
      }
      verify_sign_in: {
        Args: { p_email: string; p_ip_hash: string; p_work_id: string }
        Returns: {
          outcome: string
          profile_id: string
          retry_after: string
        }[]
      }
      void_log: { Args: { p_log_id: string; p_reason: string }; Returns: undefined }
    }
    Enums: {
      app_locale: 'pt' | 'en'
      app_role: 'tecnico' | 'team_lead' | 'consulta'
      hour_reading_source: 'manual' | 'mqtt'
      notification_channel: 'email' | 'push'
      notification_status: 'queued' | 'sending' | 'sent' | 'failed'
      session_revoked_reason: 'sign_out' | 'timeout' | 'not_me' | 'deactivated'
      task_status: 'scheduled' | 'due_soon' | 'due' | 'overdue' | 'done' | 'cancelled'
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_locale: ['pt', 'en'],
      app_role: ['tecnico', 'team_lead', 'consulta'],
      hour_reading_source: ['manual', 'mqtt'],
      notification_channel: ['email', 'push'],
      notification_status: ['queued', 'sending', 'sent', 'failed'],
      session_revoked_reason: ['sign_out', 'timeout', 'not_me', 'deactivated'],
      task_status: ['scheduled', 'due_soon', 'due', 'overdue', 'done', 'cancelled'],
    },
  },
} as const
