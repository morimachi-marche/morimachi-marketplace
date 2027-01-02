
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "admins": {
                  Row: {
                    "auth_user_id": string | null,"created_at": string,"id": string,"removed_at": string | null,"role": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth_user_id"?: string | null,"created_at"?: string,"id"?: string,"removed_at"?: string | null,"role": string
                  }
                  Update: {
                    "auth_user_id"?: string | null,"created_at"?: string,"id"?: string,"removed_at"?: string | null,"role"?: string
                  }
                  Relationships: [
                    
                  ]
                },"expiring_links": {
                  Row: {
                    "auth_user_id": string | null,"created_at": string,"expires_at": string,"id": string,"producer_invitation_id": string | null,"purpose": string,"revoked_at": string | null,"token_hash": string,"used_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "auth_user_id"?: string | null,"created_at"?: string,"expires_at": string,"id": string,"producer_invitation_id"?: string | null,"purpose": string,"revoked_at"?: string | null,"token_hash": string,"used_at"?: string | null
                  }
                  Update: {
                    "auth_user_id"?: string | null,"created_at"?: string,"expires_at"?: string,"id"?: string,"producer_invitation_id"?: string | null,"purpose"?: string,"revoked_at"?: string | null,"token_hash"?: string,"used_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "expiring_links_producer_invitation_id_fkey"
      columns: ["producer_invitation_id"]
isOneToOne: false
      referencedRelation: "producer_invitations"
      referencedColumns: ["id"]
    }
                  ]
                },"home_carousel_slides": {
                  Row: {
                    "created_at": string,"heading": string,"id": string,"link_path": string,"note": string,"photo_path": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"heading": string,"id"?: string,"link_path": string,"note"?: string,"photo_path": string,"sort_order": number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"heading"?: string,"id"?: string,"link_path"?: string,"note"?: string,"photo_path"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"home_section_items": {
                  Row: {
                    "created_at": string,"id": string,"kind": string,"producer_id": string | null,"product_id": string | null,"section_id": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"kind": string,"producer_id"?: string | null,"product_id"?: string | null,"section_id": string,"sort_order": number
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"kind"?: string,"producer_id"?: string | null,"product_id"?: string | null,"section_id"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "home_section_items_producer_id_fkey"
      columns: ["producer_id"]
isOneToOne: false
      referencedRelation: "producers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "home_section_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "home_section_items_section_fkey"
      columns: ["section_id","kind"]
isOneToOne: false
      referencedRelation: "home_sections"
      referencedColumns: ["id","kind"]
    }
                  ]
                },"home_sections": {
                  Row: {
                    "created_at": string,"heading": string,"id": string,"kind": string,"note": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"heading": string,"id"?: string,"kind": string,"note"?: string,"sort_order": number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"heading"?: string,"id"?: string,"kind"?: string,"note"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"login_sessions": {
                  Row: {
                    "auth_user_id": string,"created_at": string,"reauthenticated_at": string | null,"second_factor_verified_at": string | null,"session_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth_user_id": string,"created_at"?: string,"reauthenticated_at"?: string | null,"second_factor_verified_at"?: string | null,"session_id": string
                  }
                  Update: {
                    "auth_user_id"?: string,"created_at"?: string,"reauthenticated_at"?: string | null,"second_factor_verified_at"?: string | null,"session_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"login_throttles": {
                  Row: {
                    "email_key": string,"last_password_failure_at": string | null,"last_second_factor_failure_at": string | null,"password_failures": number,"reset_marker_hash": string | null,"reset_marker_issued_at": string | null,"second_factor_failures": number
                  }
                  ComputedFields: never
                  Insert: {
                    "email_key": string,"last_password_failure_at"?: string | null,"last_second_factor_failure_at"?: string | null,"password_failures"?: number,"reset_marker_hash"?: string | null,"reset_marker_issued_at"?: string | null,"second_factor_failures"?: number
                  }
                  Update: {
                    "email_key"?: string,"last_password_failure_at"?: string | null,"last_second_factor_failure_at"?: string | null,"password_failures"?: number,"reset_marker_hash"?: string | null,"reset_marker_issued_at"?: string | null,"second_factor_failures"?: number
                  }
                  Relationships: [
                    
                  ]
                },"member_addresses": {
                  Row: {
                    "address_line": string,"building": string | null,"created_at": string,"id": string,"is_default": boolean,"member_id": string,"phone": string,"postal_code": string,"prefecture_code": number,"recipient_name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address_line": string,"building"?: string | null,"created_at"?: string,"id"?: string,"is_default"?: boolean,"member_id": string,"phone": string,"postal_code": string,"prefecture_code": number,"recipient_name": string,"updated_at"?: string
                  }
                  Update: {
                    "address_line"?: string,"building"?: string | null,"created_at"?: string,"id"?: string,"is_default"?: boolean,"member_id"?: string,"phone"?: string,"postal_code"?: string,"prefecture_code"?: number,"recipient_name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "member_addresses_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"members": {
                  Row: {
                    "auth_user_id": string | null,"created_at": string,"id": string,"terms_agreed_at": string,"withdrawn_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "auth_user_id"?: string | null,"created_at"?: string,"id"?: string,"terms_agreed_at": string,"withdrawn_at"?: string | null
                  }
                  Update: {
                    "auth_user_id"?: string | null,"created_at"?: string,"id"?: string,"terms_agreed_at"?: string,"withdrawn_at"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"producer_applications": {
                  Row: {
                    "applicant_name": string,"applied_at": string,"email": string,"handled_at": string | null,"handled_by_admin_id": string | null,"id": string,"invitation_id": string | null,"items": string,"result": string | null,"shop_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "applicant_name": string,"applied_at"?: string,"email": string,"handled_at"?: string | null,"handled_by_admin_id"?: string | null,"id"?: string,"invitation_id"?: string | null,"items": string,"result"?: string | null,"shop_name": string
                  }
                  Update: {
                    "applicant_name"?: string,"applied_at"?: string,"email"?: string,"handled_at"?: string | null,"handled_by_admin_id"?: string | null,"id"?: string,"invitation_id"?: string | null,"items"?: string,"result"?: string | null,"shop_name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "producer_applications_handled_by_admin_id_fkey"
      columns: ["handled_by_admin_id"]
isOneToOne: false
      referencedRelation: "admins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "producer_applications_invitation_id_fkey"
      columns: ["invitation_id"]
isOneToOne: false
      referencedRelation: "producer_invitations"
      referencedColumns: ["id"]
    }
                  ]
                },"producer_fee_rate_changes": {
                  Row: {
                    "changed_at": string,"changed_by_admin_id": string,"id": string,"new_percent": number,"previous_percent": number,"producer_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "changed_at"?: string,"changed_by_admin_id": string,"id"?: string,"new_percent": number,"previous_percent": number,"producer_id": string
                  }
                  Update: {
                    "changed_at"?: string,"changed_by_admin_id"?: string,"id"?: string,"new_percent"?: number,"previous_percent"?: number,"producer_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "producer_fee_rate_changes_changed_by_admin_id_fkey"
      columns: ["changed_by_admin_id"]
isOneToOne: false
      referencedRelation: "admins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "producer_fee_rate_changes_producer_id_fkey"
      columns: ["producer_id"]
isOneToOne: false
      referencedRelation: "producers"
      referencedColumns: ["id"]
    }
                  ]
                },"producer_invitations": {
                  Row: {
                    "accepted_at": string | null,"cancelled_at": string | null,"created_at": string,"email": string | null,"id": string,"invited_by_admin_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"cancelled_at"?: string | null,"created_at"?: string,"email"?: string | null,"id"?: string,"invited_by_admin_id": string
                  }
                  Update: {
                    "accepted_at"?: string | null,"cancelled_at"?: string | null,"created_at"?: string,"email"?: string | null,"id"?: string,"invited_by_admin_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "producer_invitations_invited_by_admin_id_fkey"
      columns: ["invited_by_admin_id"]
isOneToOne: false
      referencedRelation: "admins"
      referencedColumns: ["id"]
    }
                  ]
                },"producer_page_articles": {
                  Row: {
                    "body": string,"created_at": string,"heading": string,"id": string,"photo_path": string,"producer_id": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"heading": string,"id"?: string,"photo_path": string,"producer_id": string,"sort_order": number,"updated_at"?: string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"heading"?: string,"id"?: string,"photo_path"?: string,"producer_id"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "producer_page_articles_producer_id_fkey"
      columns: ["producer_id"]
isOneToOne: false
      referencedRelation: "producers"
      referencedColumns: ["id"]
    }
                  ]
                },"producer_page_hide_records": {
                  Row: {
                    "action": string,"changed_at": string,"changed_by_admin_id": string,"fix_reported_at": string | null,"hidden_record_id": string | null,"id": string,"missing_fields": (string)[] | null,"notification_id": string | null,"open_hides_after": number,"page_published": boolean | null,"producer_id": string,"reason": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"changed_at"?: string,"changed_by_admin_id": string,"fix_reported_at"?: string | null,"hidden_record_id"?: string | null,"id"?: string,"missing_fields"?: (string)[] | null,"notification_id"?: string | null,"open_hides_after": number,"page_published"?: boolean | null,"producer_id": string,"reason": string
                  }
                  Update: {
                    "action"?: string,"changed_at"?: string,"changed_by_admin_id"?: string,"fix_reported_at"?: string | null,"hidden_record_id"?: string | null,"id"?: string,"missing_fields"?: (string)[] | null,"notification_id"?: string | null,"open_hides_after"?: number,"page_published"?: boolean | null,"producer_id"?: string,"reason"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "producer_page_hide_records_changed_by_admin_id_fkey"
      columns: ["changed_by_admin_id"]
isOneToOne: false
      referencedRelation: "admins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "producer_page_hide_records_hidden_record_id_fkey"
      columns: ["hidden_record_id"]
isOneToOne: false
      referencedRelation: "producer_page_hide_records"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "producer_page_hide_records_notification_id_fkey"
      columns: ["notification_id"]
isOneToOne: true
      referencedRelation: "sent_notifications"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "producer_page_hide_records_producer_id_fkey"
      columns: ["producer_id"]
isOneToOne: false
      referencedRelation: "producers"
      referencedColumns: ["id"]
    }
                  ]
                },"producer_page_hide_unresolved_notes": {
                  Row: {
                    "body": string,"fix_reported_at": string,"hide_record_id": string,"id": string,"notification_id": string,"producer_id": string,"sent_at": string,"sent_by_admin_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"fix_reported_at": string,"hide_record_id": string,"id"?: string,"notification_id": string,"producer_id": string,"sent_at"?: string,"sent_by_admin_id": string
                  }
                  Update: {
                    "body"?: string,"fix_reported_at"?: string,"hide_record_id"?: string,"id"?: string,"notification_id"?: string,"producer_id"?: string,"sent_at"?: string,"sent_by_admin_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "producer_page_hide_unresolved_notes_hide_record_id_fkey"
      columns: ["hide_record_id"]
isOneToOne: false
      referencedRelation: "producer_page_hide_records"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "producer_page_hide_unresolved_notes_notification_id_fkey"
      columns: ["notification_id"]
isOneToOne: true
      referencedRelation: "sent_notifications"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "producer_page_hide_unresolved_notes_producer_id_fkey"
      columns: ["producer_id"]
isOneToOne: false
      referencedRelation: "producers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "producer_page_hide_unresolved_notes_sent_by_admin_id_fkey"
      columns: ["sent_by_admin_id"]
isOneToOne: false
      referencedRelation: "admins"
      referencedColumns: ["id"]
    }
                  ]
                },"producer_pages": {
                  Row: {
                    "business_hours": string | null,"closed_days": string | null,"cover_photo_path": string | null,"facebook_url": string | null,"hidden_at": string | null,"instagram_url": string | null,"introduction": string | null,"line_url": string | null,"offerings": string | null,"producer_id": string,"profile_photo_path": string | null,"published_at": string | null,"shop_address": string | null,"updated_at": string,"website_url": string | null,"x_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "business_hours"?: string | null,"closed_days"?: string | null,"cover_photo_path"?: string | null,"facebook_url"?: string | null,"hidden_at"?: string | null,"instagram_url"?: string | null,"introduction"?: string | null,"line_url"?: string | null,"offerings"?: string | null,"producer_id": string,"profile_photo_path"?: string | null,"published_at"?: string | null,"shop_address"?: string | null,"updated_at"?: string,"website_url"?: string | null,"x_url"?: string | null
                  }
                  Update: {
                    "business_hours"?: string | null,"closed_days"?: string | null,"cover_photo_path"?: string | null,"facebook_url"?: string | null,"hidden_at"?: string | null,"instagram_url"?: string | null,"introduction"?: string | null,"line_url"?: string | null,"offerings"?: string | null,"producer_id"?: string,"profile_photo_path"?: string | null,"published_at"?: string | null,"shop_address"?: string | null,"updated_at"?: string,"website_url"?: string | null,"x_url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "producer_pages_producer_id_fkey"
      columns: ["producer_id"]
isOneToOne: true
      referencedRelation: "producers"
      referencedColumns: ["id"]
    }
                  ]
                },"producer_profiles": {
                  Row: {
                    "address_line": string | null,"building": string | null,"closed_weekdays": (number)[],"display_name": string | null,"phone": string | null,"postal_code": string | null,"prefecture_code": number | null,"producer_id": string,"representative_name": string | null,"seller_name": string | null,"seller_type": string | null,"shipping_prefecture_code": number | null,"updated_at": string,"yamato_credit_contract": boolean | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address_line"?: string | null,"building"?: string | null,"closed_weekdays"?: (number)[],"display_name"?: string | null,"phone"?: string | null,"postal_code"?: string | null,"prefecture_code"?: number | null,"producer_id": string,"representative_name"?: string | null,"seller_name"?: string | null,"seller_type"?: string | null,"shipping_prefecture_code"?: number | null,"updated_at"?: string,"yamato_credit_contract"?: boolean | null
                  }
                  Update: {
                    "address_line"?: string | null,"building"?: string | null,"closed_weekdays"?: (number)[],"display_name"?: string | null,"phone"?: string | null,"postal_code"?: string | null,"prefecture_code"?: number | null,"producer_id"?: string,"representative_name"?: string | null,"seller_name"?: string | null,"seller_type"?: string | null,"shipping_prefecture_code"?: number | null,"updated_at"?: string,"yamato_credit_contract"?: boolean | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "producer_profiles_producer_id_fkey"
      columns: ["producer_id"]
isOneToOne: true
      referencedRelation: "producers"
      referencedColumns: ["id"]
    }
                  ]
                },"producer_stripe_notices": {
                  Row: {
                    "created_at": string,"notification_id": string,"payments_enabled": boolean,"payouts_enabled": boolean,"producer_id": string,"requirements_deadline": string | null,"requirements_due": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"notification_id": string,"payments_enabled": boolean,"payouts_enabled": boolean,"producer_id": string,"requirements_deadline"?: string | null,"requirements_due": boolean
                  }
                  Update: {
                    "created_at"?: string,"notification_id"?: string,"payments_enabled"?: boolean,"payouts_enabled"?: boolean,"producer_id"?: string,"requirements_deadline"?: string | null,"requirements_due"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "producer_stripe_notices_notification_id_fkey"
      columns: ["notification_id"]
isOneToOne: true
      referencedRelation: "sent_notifications"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "producer_stripe_notices_producer_id_fkey"
      columns: ["producer_id"]
isOneToOne: false
      referencedRelation: "producers"
      referencedColumns: ["id"]
    }
                  ]
                },"producer_temporary_closed_dates": {
                  Row: {
                    "closed_on": string,"producer_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "closed_on": string,"producer_id": string
                  }
                  Update: {
                    "closed_on"?: string,"producer_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "producer_temporary_closed_dates_producer_id_fkey"
      columns: ["producer_id"]
isOneToOne: false
      referencedRelation: "producers"
      referencedColumns: ["id"]
    }
                  ]
                },"producers": {
                  Row: {
                    "application_fee_percent": number,"created_at": string,"id": string,"invitation_id": string,"member_id": string,"removed_at": string | null,"stripe_account_attempted_at": string | null,"stripe_account_id": string | null,"stripe_checked_at": string | null,"stripe_payments_enabled": boolean,"stripe_payments_stopped_at": string | null,"stripe_payouts_enabled": boolean,"stripe_requirements_deadline": string | null,"stripe_requirements_due": boolean,"stripe_state_version": number,"terms_agreed_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "application_fee_percent"?: number,"created_at"?: string,"id"?: string,"invitation_id": string,"member_id": string,"removed_at"?: string | null,"stripe_account_attempted_at"?: string | null,"stripe_account_id"?: string | null,"stripe_checked_at"?: string | null,"stripe_payments_enabled"?: boolean,"stripe_payments_stopped_at"?: string | null,"stripe_payouts_enabled"?: boolean,"stripe_requirements_deadline"?: string | null,"stripe_requirements_due"?: boolean,"stripe_state_version"?: number,"terms_agreed_at": string
                  }
                  Update: {
                    "application_fee_percent"?: number,"created_at"?: string,"id"?: string,"invitation_id"?: string,"member_id"?: string,"removed_at"?: string | null,"stripe_account_attempted_at"?: string | null,"stripe_account_id"?: string | null,"stripe_checked_at"?: string | null,"stripe_payments_enabled"?: boolean,"stripe_payments_stopped_at"?: string | null,"stripe_payouts_enabled"?: boolean,"stripe_requirements_deadline"?: string | null,"stripe_requirements_due"?: boolean,"stripe_state_version"?: number,"terms_agreed_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "producers_invitation_id_fkey"
      columns: ["invitation_id"]
isOneToOne: true
      referencedRelation: "producer_invitations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "producers_member_id_fkey"
      columns: ["member_id"]
isOneToOne: true
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"product_admin_checks": {
                  Row: {
                    "checked_at": string,"checked_by_admin_id": string,"product_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "checked_at"?: string,"checked_by_admin_id": string,"product_id": string
                  }
                  Update: {
                    "checked_at"?: string,"checked_by_admin_id"?: string,"product_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_admin_checks_checked_by_admin_id_fkey"
      columns: ["checked_by_admin_id"]
isOneToOne: false
      referencedRelation: "admins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_admin_checks_product_id_fkey"
      columns: ["product_id"]
isOneToOne: true
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"product_admin_notes": {
                  Row: {
                    "body": string,"closed_at": string | null,"closed_by_admin_id": string | null,"id": string,"notification_id": string,"producer_id": string,"product_id": string,"product_name": string,"sent_at": string,"sent_by_admin_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"closed_at"?: string | null,"closed_by_admin_id"?: string | null,"id"?: string,"notification_id": string,"producer_id": string,"product_id": string,"product_name": string,"sent_at"?: string,"sent_by_admin_id": string
                  }
                  Update: {
                    "body"?: string,"closed_at"?: string | null,"closed_by_admin_id"?: string | null,"id"?: string,"notification_id"?: string,"producer_id"?: string,"product_id"?: string,"product_name"?: string,"sent_at"?: string,"sent_by_admin_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_admin_notes_closed_by_admin_id_fkey"
      columns: ["closed_by_admin_id"]
isOneToOne: false
      referencedRelation: "admins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_admin_notes_notification_id_fkey"
      columns: ["notification_id"]
isOneToOne: true
      referencedRelation: "sent_notifications"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_admin_notes_producer_id_fkey"
      columns: ["producer_id"]
isOneToOne: false
      referencedRelation: "producers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_admin_notes_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_admin_notes_sent_by_admin_id_fkey"
      columns: ["sent_by_admin_id"]
isOneToOne: false
      referencedRelation: "admins"
      referencedColumns: ["id"]
    }
                  ]
                },"product_hide_records": {
                  Row: {
                    "action": string,"changed_at": string,"changed_by_admin_id": string,"fix_reported_at": string | null,"hidden_record_id": string | null,"id": string,"notification_id": string | null,"open_hides_after": number,"producer_id": string,"product_id": string,"product_name": string,"reason": string,"restored_sales_stopped": boolean | null,"restored_status": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"changed_at"?: string,"changed_by_admin_id": string,"fix_reported_at"?: string | null,"hidden_record_id"?: string | null,"id"?: string,"notification_id"?: string | null,"open_hides_after": number,"producer_id": string,"product_id": string,"product_name": string,"reason": string,"restored_sales_stopped"?: boolean | null,"restored_status"?: string | null
                  }
                  Update: {
                    "action"?: string,"changed_at"?: string,"changed_by_admin_id"?: string,"fix_reported_at"?: string | null,"hidden_record_id"?: string | null,"id"?: string,"notification_id"?: string | null,"open_hides_after"?: number,"producer_id"?: string,"product_id"?: string,"product_name"?: string,"reason"?: string,"restored_sales_stopped"?: boolean | null,"restored_status"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_hide_records_changed_by_admin_id_fkey"
      columns: ["changed_by_admin_id"]
isOneToOne: false
      referencedRelation: "admins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_hide_records_hidden_record_id_fkey"
      columns: ["hidden_record_id"]
isOneToOne: false
      referencedRelation: "product_hide_records"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_hide_records_notification_id_fkey"
      columns: ["notification_id"]
isOneToOne: true
      referencedRelation: "sent_notifications"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_hide_records_producer_id_fkey"
      columns: ["producer_id"]
isOneToOne: false
      referencedRelation: "producers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_hide_records_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"product_hide_unresolved_notes": {
                  Row: {
                    "body": string,"fix_reported_at": string,"hide_record_id": string,"id": string,"notification_id": string,"producer_id": string,"product_id": string,"product_name": string,"sent_at": string,"sent_by_admin_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"fix_reported_at": string,"hide_record_id": string,"id"?: string,"notification_id": string,"producer_id": string,"product_id": string,"product_name": string,"sent_at"?: string,"sent_by_admin_id": string
                  }
                  Update: {
                    "body"?: string,"fix_reported_at"?: string,"hide_record_id"?: string,"id"?: string,"notification_id"?: string,"producer_id"?: string,"product_id"?: string,"product_name"?: string,"sent_at"?: string,"sent_by_admin_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_hide_unresolved_notes_hide_record_id_fkey"
      columns: ["hide_record_id"]
isOneToOne: false
      referencedRelation: "product_hide_records"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_hide_unresolved_notes_notification_id_fkey"
      columns: ["notification_id"]
isOneToOne: true
      referencedRelation: "sent_notifications"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_hide_unresolved_notes_producer_id_fkey"
      columns: ["producer_id"]
isOneToOne: false
      referencedRelation: "producers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_hide_unresolved_notes_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_hide_unresolved_notes_sent_by_admin_id_fkey"
      columns: ["sent_by_admin_id"]
isOneToOne: false
      referencedRelation: "admins"
      referencedColumns: ["id"]
    }
                  ]
                },"product_reports": {
                  Row: {
                    "answer": string | null,"answer_due_on": string,"answer_reason": string | null,"answered_at": string | null,"body": string,"closed_at": string | null,"closed_by_admin_id": string | null,"id": string,"kind": string,"notification_id": string,"producer_id": string,"product_id": string,"product_name": string,"reported_at": string,"reporter_member_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answer"?: string | null,"answer_due_on"?: never,"answer_reason"?: string | null,"answered_at"?: string | null,"body": string,"closed_at"?: string | null,"closed_by_admin_id"?: string | null,"id"?: string,"kind": string,"notification_id": string,"producer_id": string,"product_id": string,"product_name": string,"reported_at"?: string,"reporter_member_id": string
                  }
                  Update: {
                    "answer"?: string | null,"answer_due_on"?: never,"answer_reason"?: string | null,"answered_at"?: string | null,"body"?: string,"closed_at"?: string | null,"closed_by_admin_id"?: string | null,"id"?: string,"kind"?: string,"notification_id"?: string,"producer_id"?: string,"product_id"?: string,"product_name"?: string,"reported_at"?: string,"reporter_member_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_reports_closed_by_admin_id_fkey"
      columns: ["closed_by_admin_id"]
isOneToOne: false
      referencedRelation: "admins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_reports_notification_id_fkey"
      columns: ["notification_id"]
isOneToOne: true
      referencedRelation: "sent_notifications"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_reports_producer_id_fkey"
      columns: ["producer_id"]
isOneToOne: false
      referencedRelation: "producers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_reports_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "product_reports_reporter_member_id_fkey"
      columns: ["reporter_member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"products": {
                  Row: {
                    "accepts_buyer_returns": boolean | null,"accepts_delivery_date": boolean,"cancellation_fee_percent": number | null,"created_at": string,"delivery_days": number | null,"description": string | null,"flat_shipping_fee": number | null,"free_shipping_min_quantity": number | null,"fulfillment_method": string | null,"hidden_at": string | null,"id": string,"labeling": string | null,"license_confirmed_at": string | null,"max_quantity": number | null,"name": string | null,"no_hokkaido_okinawa": boolean,"order_answer_required": boolean,"order_question": string | null,"photo_paths": (string)[],"pickup_place": string | null,"preparation_days": number | null,"price": number | null,"producer_id": string,"published_at": string | null,"regional_cool": boolean | null,"regional_size": number | null,"return_fee": number | null,"sales_stop_note": string | null,"sales_stopped": boolean,"same_day_order_deadline": string | null,"shipping_fee_type": string | null,"status": string,"stock": number | null,"tax_rate": string | null,"unit_label": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "accepts_buyer_returns"?: boolean | null,"accepts_delivery_date"?: boolean,"cancellation_fee_percent"?: number | null,"created_at"?: string,"delivery_days"?: number | null,"description"?: string | null,"flat_shipping_fee"?: number | null,"free_shipping_min_quantity"?: number | null,"fulfillment_method"?: string | null,"hidden_at"?: string | null,"id"?: string,"labeling"?: string | null,"license_confirmed_at"?: string | null,"max_quantity"?: number | null,"name"?: string | null,"no_hokkaido_okinawa"?: boolean,"order_answer_required"?: boolean,"order_question"?: string | null,"photo_paths"?: (string)[],"pickup_place"?: string | null,"preparation_days"?: number | null,"price"?: number | null,"producer_id": string,"published_at"?: string | null,"regional_cool"?: boolean | null,"regional_size"?: number | null,"return_fee"?: number | null,"sales_stop_note"?: string | null,"sales_stopped"?: boolean,"same_day_order_deadline"?: string | null,"shipping_fee_type"?: string | null,"status"?: string,"stock"?: number | null,"tax_rate"?: string | null,"unit_label"?: string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "accepts_buyer_returns"?: boolean | null,"accepts_delivery_date"?: boolean,"cancellation_fee_percent"?: number | null,"created_at"?: string,"delivery_days"?: number | null,"description"?: string | null,"flat_shipping_fee"?: number | null,"free_shipping_min_quantity"?: number | null,"fulfillment_method"?: string | null,"hidden_at"?: string | null,"id"?: string,"labeling"?: string | null,"license_confirmed_at"?: string | null,"max_quantity"?: number | null,"name"?: string | null,"no_hokkaido_okinawa"?: boolean,"order_answer_required"?: boolean,"order_question"?: string | null,"photo_paths"?: (string)[],"pickup_place"?: string | null,"preparation_days"?: number | null,"price"?: number | null,"producer_id"?: string,"published_at"?: string | null,"regional_cool"?: boolean | null,"regional_size"?: number | null,"return_fee"?: number | null,"sales_stop_note"?: string | null,"sales_stopped"?: boolean,"same_day_order_deadline"?: string | null,"shipping_fee_type"?: string | null,"status"?: string,"stock"?: number | null,"tax_rate"?: string | null,"unit_label"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "products_producer_id_fkey"
      columns: ["producer_id"]
isOneToOne: false
      referencedRelation: "producers"
      referencedColumns: ["id"]
    }
                  ]
                },"second_factor_removals": {
                  Row: {
                    "id": string,"removed_admin_id": string | null,"removed_at": string,"removed_by_admin_id": string,"removed_member_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"removed_admin_id"?: string | null,"removed_at"?: string,"removed_by_admin_id": string,"removed_member_id"?: string | null
                  }
                  Update: {
                    "id"?: string,"removed_admin_id"?: string | null,"removed_at"?: string,"removed_by_admin_id"?: string,"removed_member_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "second_factor_removals_removed_admin_id_fkey"
      columns: ["removed_admin_id"]
isOneToOne: false
      referencedRelation: "admins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "second_factor_removals_removed_by_admin_id_fkey"
      columns: ["removed_by_admin_id"]
isOneToOne: false
      referencedRelation: "admins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "second_factor_removals_removed_member_id_fkey"
      columns: ["removed_member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    }
                  ]
                },"sent_notifications": {
                  Row: {
                    "created_at": string,"id": string,"kind": string,"recipient_admin_id": string | null,"recipient_link_id": string | null,"recipient_member_id": string | null,"recipient_producer_id": string | null,"second_factor_id": string | null,"second_factor_removal_id": string | null,"sent_at": string | null,"skipped_at": string | null,"undelivered_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id": string,"kind": string,"recipient_admin_id"?: string | null,"recipient_link_id"?: string | null,"recipient_member_id"?: string | null,"recipient_producer_id"?: string | null,"second_factor_id"?: string | null,"second_factor_removal_id"?: string | null,"sent_at"?: string | null,"skipped_at"?: string | null,"undelivered_at"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"kind"?: string,"recipient_admin_id"?: string | null,"recipient_link_id"?: string | null,"recipient_member_id"?: string | null,"recipient_producer_id"?: string | null,"second_factor_id"?: string | null,"second_factor_removal_id"?: string | null,"sent_at"?: string | null,"skipped_at"?: string | null,"undelivered_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "sent_notifications_recipient_admin_id_fkey"
      columns: ["recipient_admin_id"]
isOneToOne: false
      referencedRelation: "admins"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sent_notifications_recipient_link_id_fkey"
      columns: ["recipient_link_id"]
isOneToOne: false
      referencedRelation: "expiring_links"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sent_notifications_recipient_member_id_fkey"
      columns: ["recipient_member_id"]
isOneToOne: false
      referencedRelation: "members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sent_notifications_recipient_producer_id_fkey"
      columns: ["recipient_producer_id"]
isOneToOne: false
      referencedRelation: "producers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sent_notifications_second_factor_removal_id_fkey"
      columns: ["second_factor_removal_id"]
isOneToOne: true
      referencedRelation: "second_factor_removals"
      referencedColumns: ["id"]
    }
                  ]
                },"shipping_cool_fees": {
                  Row: {
                    "amount": number,"size": number
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"size": number
                  }
                  Update: {
                    "amount"?: number,"size"?: number
                  }
                  Relationships: [
                    
                  ]
                },"shipping_intra_prefecture_rates": {
                  Row: {
                    "amount": number,"from_region": number,"size": number
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"from_region": number,"size": number
                  }
                  Update: {
                    "amount"?: number,"from_region"?: number,"size"?: number
                  }
                  Relationships: [
                    
                  ]
                },"shipping_rate_table": {
                  Row: {
                    "checked_on": string,"id": boolean,"imported_at": string,"imported_by_admin_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "checked_on": string,"id"?: boolean,"imported_at"?: string,"imported_by_admin_id"?: string | null
                  }
                  Update: {
                    "checked_on"?: string,"id"?: boolean,"imported_at"?: string,"imported_by_admin_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"shipping_rates": {
                  Row: {
                    "amount": number,"from_region": number,"size": number,"to_region": number
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"from_region": number,"size": number,"to_region": number
                  }
                  Update: {
                    "amount"?: number,"from_region"?: number,"size"?: number,"to_region"?: number
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "account_active_account_kind":
{ Args: { "p_auth_user_id": string }; Returns: string
                           },
"account_admin_remove_second_factors":
{ Args: { "p_auth_user_id": string,"p_producer_id": string,"p_session_id": string }; Returns: Database["public"]['CompositeTypes']["account_second_factor_completion"]
                          SetofOptions: {
        from: "*"
        to: "account_second_factor_completion"
        isOneToOne: true
        isSetofReturn: false
      } },
"account_check_password_reset_link":
{ Args: { "p_token_hash": string }; Returns: string
                           },
"account_check_second_factor_link":
{ Args: { "p_token_hash": string }; Returns: Database["public"]['CompositeTypes']["account_second_factor_link"]
                          SetofOptions: {
        from: "*"
        to: "account_second_factor_link"
        isOneToOne: true
        isSetofReturn: false
      } },
"account_claim_password_reset":
{ Args: { "p_token_hash": string }; Returns: Database["public"]['CompositeTypes']["account_password_reset_claim"]
                          SetofOptions: {
        from: "*"
        to: "account_password_reset_claim"
        isOneToOne: true
        isSetofReturn: false
      } },
"account_complete_second_factor":
{ Args: { "p_auth_user_id": string,"p_email_key": string,"p_link_token_hash"?: string,"p_session_id": string }; Returns: Database["public"]['CompositeTypes']["account_second_factor_completion"]
                          SetofOptions: {
        from: "*"
        to: "account_second_factor_completion"
        isOneToOne: true
        isSetofReturn: false
      } },
"account_confirm_registration":
{ Args: { "p_token_hash": string }; Returns: string
                           },
"account_current_login_status":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['CompositeTypes']["account_login_status"]
                          SetofOptions: {
        from: "*"
        to: "account_login_status"
        isOneToOne: true
        isSetofReturn: false
      } },
"account_current_member_id":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"account_current_verified_factor_count":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"account_delete_expired_pending_logins":
{ Args: { "p_limit": number }; Returns: number
                           },
"account_delete_idle_login_throttles":
{ Args: { "p_limit": number }; Returns: number
                           },
"account_end_current_login":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"account_find_registration_target":
{ Args: { "p_email": string }; Returns: Database["public"]['CompositeTypes']["account_registration_target"]
                          SetofOptions: {
        from: "*"
        to: "account_registration_target"
        isOneToOne: true
        isSetofReturn: false
      } },
"account_finish_password_reset":
{ Args: { "p_auth_user_id": string,"p_email_key": string,"p_marker_hash": string }; Returns: undefined
                           },
"account_finish_second_factor_addition":
{ Args: { "p_auth_user_id": string,"p_session_id": string }; Returns: Database["public"]['CompositeTypes']["account_second_factor_completion"]
                          SetofOptions: {
        from: "*"
        to: "account_second_factor_completion"
        isOneToOne: true
        isSetofReturn: false
      } },
"account_list_expired_applications":
{ Args: { "p_limit": number }; Returns: string[]
                           },
"account_list_producer_second_factor_removals":
{ Args: { "p_producer_id": string }; Returns: {
              "removed_at": string,"removed_by_email": string
            }[]
                           },
"account_list_withdrawn_accounts":
{ Args: { "p_limit": number }; Returns: string[]
                           },
"account_lock_active_account":
{ Args: { "p_auth_user_id": string }; Returns: string
                           },
"account_lock_signed_in_session":
{ Args: { "p_auth_user_id": string,"p_session_id": string }; Returns: boolean
                           },
"account_login_allowed":
{ Args: { "p_email_key": string,"p_marker_hash"?: string }; Returns: boolean
                           },
"account_login_is_complete":
{ Args: { "p_auth_user_id": string,"p_second_factor_verified_at": string }; Returns: boolean
                           },
"account_notification_recipient":
{ Args: { "p_auth_user_id": string }; Returns: Database["public"]['CompositeTypes']["account_notification_recipient"]
                          SetofOptions: {
        from: "*"
        to: "account_notification_recipient"
        isOneToOne: true
        isSetofReturn: false
      } },
"account_reauthentication_valid":
{ Args: { "p_auth_user_id": string,"p_session_id": string }; Returns: boolean
                           },
"account_record_admin_login":
{ Args: { "p_auth_user_id": string,"p_session_id": string }; Returns: string
                           },
"account_record_login":
{ Args: { "p_auth_user_id": string,"p_session_id": string }; Returns: string
                           },
"account_record_login_failure":
{ Args: { "p_email_key": string }; Returns: undefined
                           },
"account_record_login_success":
{ Args: { "p_auth_user_id": string,"p_email_key": string }; Returns: boolean
                           },
"account_record_password_reset":
{ Args: { "p_auth_user_id": string,"p_expires_at": string,"p_link_id": string,"p_notification_id": string,"p_token_hash": string }; Returns: boolean
                           },
"account_record_reauthentication":
{ Args: { "p_auth_user_id": string,"p_email_key": string,"p_session_id": string }; Returns: boolean
                           },
"account_record_registered_factor_notifications":
{ Args: { "p_auth_user_id": string }; Returns: (string)[]
                           },
"account_record_registration":
{ Args: { "p_auth_user_id": string,"p_expires_at": string,"p_link_id": string,"p_notification_id": string,"p_token_hash": string }; Returns: undefined
                           },
"account_record_second_factor_failure":
{ Args: { "p_email_key": string }; Returns: undefined
                           },
"account_record_second_factor_link":
{ Args: { "p_auth_user_id": string,"p_expires_at": string,"p_link_id": string,"p_notification_id": string,"p_session_id": string,"p_token_hash": string }; Returns: boolean
                           },
"account_remove_second_factor":
{ Args: { "p_auth_user_id": string,"p_email_key": string,"p_factor_id": string,"p_session_id": string }; Returns: Database["public"]['CompositeTypes']["account_second_factor_completion"]
                          SetofOptions: {
        from: "*"
        to: "account_second_factor_completion"
        isOneToOne: true
        isSetofReturn: false
      } },
"account_requires_second_factor":
{ Args: { "p_auth_user_id": string }; Returns: boolean
                           },
"account_second_factor_allowed":
{ Args: { "p_email_key": string }; Returns: boolean
                           },
"account_verified_factor_count":
{ Args: { "p_auth_user_id": string }; Returns: number
                           },
"account_withdraw_member":
{ Args: { "p_auth_user_id": string,"p_email_key": string,"p_session_id": string }; Returns: string
                           },
"account_withdrawal_allowed":
{ Args: { "p_member_id": string }; Returns: boolean
                           },
"admin_add_home_section_item":
{ Args: { "p_auth_user_id": string,"p_section_id": string,"p_session_id": string,"p_target_id": string }; Returns: string
                           },
"admin_create_first_owner":
{ Args: { "p_auth_user_id": string }; Returns: string
                           },
"admin_create_home_carousel_slide":
{ Args: { "p_auth_user_id": string,"p_heading": string,"p_link_path": string,"p_note": string,"p_photo_path": string,"p_session_id": string }; Returns: Database["public"]['CompositeTypes']["admin_home_carousel_slide_result"]
                          SetofOptions: {
        from: "*"
        to: "admin_home_carousel_slide_result"
        isOneToOne: true
        isSetofReturn: false
      } },
"admin_create_home_section":
{ Args: { "p_auth_user_id": string,"p_heading": string,"p_kind": string,"p_note": string,"p_session_id": string }; Returns: Database["public"]['CompositeTypes']["admin_home_section_result"]
                          SetofOptions: {
        from: "*"
        to: "admin_home_section_result"
        isOneToOne: true
        isSetofReturn: false
      } },
"admin_delete_home_carousel_slide":
{ Args: { "p_auth_user_id": string,"p_session_id": string,"p_slide_id": string }; Returns: string
                           },
"admin_delete_home_section":
{ Args: { "p_auth_user_id": string,"p_section_id": string,"p_session_id": string }; Returns: string
                           },
"admin_find_account":
{ Args: { "p_auth_user_id": string }; Returns: Database["public"]['CompositeTypes']["admin_account"]
                          SetofOptions: {
        from: "*"
        to: "admin_account"
        isOneToOne: true
        isSetofReturn: false
      } },
"admin_list_home_carousel_slides_public":
{ Args: Record<PropertyKey, never>; Returns: {
              "heading": string,"link_path": string,"note": string,"photo_path": string,"slide_id": string
            }[]
                           },
"admin_list_home_section_items":
{ Args: { "p_section_id": string }; Returns: {
              "item_id": string,"listed": boolean,"name": string,"photo_path": string,"target_id": string
            }[]
                           },
"admin_list_home_section_producers_public":
{ Args: { "p_per_section": number,"p_section_id": string }; Returns: {
              "cover_photo_path": string,"display_name": string,"introduction_head": string,"item_position": number,"offerings": string,"producer_id": string,"profile_photo_path": string,"section_id": string,"section_total": number
            }[]
                           },
"admin_list_home_section_products_public":
{ Args: { "p_per_section": number,"p_section_id": string }; Returns: {
              "flat_shipping_fee": number,"fulfillment_method": string,"id": string,"item_position": number,"name": string,"photo_path": string,"price": number,"producer_accepts_orders": boolean,"producer_id": string,"published_at": string,"regional_cool": boolean,"regional_size": number,"sales_stopped": boolean,"section_id": string,"section_total": number,"shipping_fee_type": string,"stock": number,"unit_label": string
            }[]
                           },
"admin_list_home_sections":
{ Args: Record<PropertyKey, never>; Returns: {
              "heading": string,"item_count": number,"kind": string,"listed_count": number,"note": string,"section_id": string
            }[]
                           },
"admin_list_home_sections_public":
{ Args: Record<PropertyKey, never>; Returns: {
              "heading": string,"kind": string,"note": string,"section_id": string
            }[]
                           },
"admin_list_unused_home_carousel_photos":
{ Args: { "p_limit": number }; Returns: string[]
                           },
"admin_lock_active_account":
{ Args: { "p_auth_user_id": string }; Returns: boolean
                           },
"admin_move_home_carousel_slide":
{ Args: { "p_auth_user_id": string,"p_position": number,"p_session_id": string,"p_slide_id": string }; Returns: string
                           },
"admin_move_home_section":
{ Args: { "p_auth_user_id": string,"p_position": number,"p_section_id": string,"p_session_id": string }; Returns: string
                           },
"admin_move_home_section_item":
{ Args: { "p_auth_user_id": string,"p_item_id": string,"p_position": number,"p_session_id": string }; Returns: string
                           },
"admin_remove_home_section_item":
{ Args: { "p_auth_user_id": string,"p_item_id": string,"p_session_id": string }; Returns: string
                           },
"admin_update_home_carousel_slide":
{ Args: { "p_auth_user_id": string,"p_heading": string,"p_link_path": string,"p_note": string,"p_photo_path": string,"p_session_id": string,"p_slide_id": string }; Returns: string
                           },
"admin_update_home_section":
{ Args: { "p_auth_user_id": string,"p_heading": string,"p_note": string,"p_section_id": string,"p_session_id": string }; Returns: string
                           },
"auth_send_email_hook":
{ Args: { "event": Json }; Returns: Json
                           },
"member_add_address":
{ Args: { "p_address_line": string,"p_building"?: string,"p_make_default": boolean,"p_phone": string,"p_postal_code": string,"p_prefecture_code": number,"p_recipient_name": string }; Returns: Database["public"]['CompositeTypes']["member_address_result"]
                          SetofOptions: {
        from: "*"
        to: "member_address_result"
        isOneToOne: true
        isSetofReturn: false
      } },
"member_delete_address":
{ Args: { "p_address_id": string }; Returns: Database["public"]['CompositeTypes']["member_address_result"]
                          SetofOptions: {
        from: "*"
        to: "member_address_result"
        isOneToOne: true
        isSetofReturn: false
      } },
"member_set_default_address":
{ Args: { "p_address_id": string }; Returns: Database["public"]['CompositeTypes']["member_address_result"]
                          SetofOptions: {
        from: "*"
        to: "member_address_result"
        isOneToOne: true
        isSetofReturn: false
      } },
"member_update_address":
{ Args: { "p_address_id": string,"p_address_line": string,"p_building"?: string,"p_make_default": boolean,"p_phone": string,"p_postal_code": string,"p_prefecture_code": number,"p_recipient_name": string }; Returns: Database["public"]['CompositeTypes']["member_address_result"]
                          SetofOptions: {
        from: "*"
        to: "member_address_result"
        isOneToOne: true
        isSetofReturn: false
      } },
"notification_list_unsent":
{ Args: { "p_limit": number }; Returns: {
              "created_at": string,
"id": string,
"kind": string,
"recipient_admin_id": string | null,
"recipient_link_id": string | null,
"recipient_member_id": string | null,
"recipient_producer_id": string | null,
"second_factor_id": string | null,
"second_factor_removal_id": string | null,
"sent_at": string | null,
"skipped_at": string | null,
"undelivered_at": string | null
            }[]
                          SetofOptions: {
        from: "*"
        to: "sent_notifications"
        isOneToOne: false
        isSetofReturn: true
      } },
"notification_record_already_registered":
{ Args: { "p_member_id": string,"p_notification_id": string }; Returns: undefined
                           },
"notification_record_member_registration_refused":
{ Args: { "p_admin_id": string,"p_notification_id": string }; Returns: undefined
                           },
"producer_accept_invitation":
{ Args: { "p_auth_user_id"?: string,"p_token_hash": string }; Returns: string
                           },
"producer_accepts_orders":
{ Args: { "p_producer_id": string }; Returns: boolean
                           },
"producer_admin_hide_page":
{ Args: { "p_auth_user_id": string,"p_producer_id": string,"p_reason": string,"p_session_id": string }; Returns: Database["public"]['CompositeTypes']["producer_page_hide_result"]
                          SetofOptions: {
        from: "*"
        to: "producer_page_hide_result"
        isOneToOne: true
        isSetofReturn: false
      } },
"producer_admin_list_open_page_hides":
{ Args: { "p_producer_id": string }; Returns: {
              "changed_at": string,"fix_reported_at": string,"id": string,"reason": string,"unresolved_body": string,"unresolved_sent_at": string
            }[]
                           },
"producer_admin_send_page_hide_unresolved":
{ Args: { "p_auth_user_id": string,"p_body": string,"p_fix_reported_at": string,"p_hide_record_id": string,"p_producer_id": string,"p_session_id": string }; Returns: Database["public"]['CompositeTypes']["producer_page_hide_result"]
                          SetofOptions: {
        from: "*"
        to: "producer_page_hide_result"
        isOneToOne: true
        isSetofReturn: false
      } },
"producer_admin_unhide_page":
{ Args: { "p_auth_user_id": string,"p_hide_record_id": string,"p_producer_id": string,"p_reason": string,"p_session_id": string }; Returns: Database["public"]['CompositeTypes']["producer_page_hide_result"]
                          SetofOptions: {
        from: "*"
        to: "producer_page_hide_result"
        isOneToOne: true
        isSetofReturn: false
      } },
"producer_cancel_invitation":
{ Args: { "p_auth_user_id": string,"p_invitation_id": string,"p_session_id": string }; Returns: string
                           },
"producer_change_fee_rate":
{ Args: { "p_auth_user_id": string,"p_percent": number,"p_producer_id": string,"p_session_id": string }; Returns: string
                           },
"producer_check_invitation_link":
{ Args: { "p_token_hash": string }; Returns: Database["public"]['CompositeTypes']["producer_invitation_link_check"]
                          SetofOptions: {
        from: "*"
        to: "producer_invitation_link_check"
        isOneToOne: true
        isSetofReturn: false
      } },
"producer_claim_pending_stripe_accounts":
{ Args: { "p_limit": number,"p_producer_id"?: string }; Returns: string[]
                           },
"producer_claim_stripe_account_checks":
{ Args: { "p_limit": number }; Returns: string[]
                           },
"producer_count_open_applications":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"producer_count_page_fix_reported":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"producer_count_payments_stopped":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"producer_create_page_article":
{ Args: { "p_body": string,"p_heading": string,"p_photo_path": string }; Returns: string
                           },
"producer_decline_application":
{ Args: { "p_application_id": string,"p_auth_user_id": string,"p_session_id": string }; Returns: string
                           },
"producer_delete_expired_applications":
{ Args: { "p_limit": number }; Returns: number
                           },
"producer_delete_page_article":
{ Args: { "p_article_id": string }; Returns: string
                           },
"producer_find_by_invitation_token":
{ Args: { "p_token_hash": string }; Returns: string
                           },
"producer_get_detail":
{ Args: { "p_producer_id": string }; Returns: {
              "application_fee_percent": number,"email": string,"producer_id": string,"removed_at": string,"role_granted_at": string,"stripe_account_id": string,"stripe_checked_at": string,"stripe_payments_enabled": boolean,"stripe_payments_stopped_at": string,"stripe_payouts_enabled": boolean,"stripe_requirements_deadline": string,"stripe_requirements_due": boolean,"terms_agreed_at": string,"viewer_is_owner": boolean
            }[]
                           },
"producer_has_active_role":
{ Args: { "p_member_id": string }; Returns: boolean
                           },
"producer_invitation_status":
{ Args: { "p_invitation_id": string,"p_link_id": string }; Returns: string
                           },
"producer_invite_applicant":
{ Args: { "p_application_id": string,"p_auth_user_id": string,"p_expires_at": string,"p_link_id": string,"p_notification_id": string,"p_session_id": string,"p_token_hash": string }; Returns: string
                           },
"producer_is_admin_email":
{ Args: { "p_email": string }; Returns: boolean
                           },
"producer_is_producer_email":
{ Args: { "p_email": string }; Returns: boolean
                           },
"producer_issue_invitation_link":
{ Args: { "p_expires_at": string,"p_invitation_id": string,"p_link_id": string,"p_notification_id": string,"p_token_hash": string }; Returns: undefined
                           },
"producer_list_fee_rate_changes":
{ Args: { "p_producer_id": string }; Returns: {
              "changed_at": string,"changed_by_email": string,"new_percent": number,"previous_percent": number
            }[]
                           },
"producer_list_handled_applications":
{ Args: Record<PropertyKey, never>; Returns: {
              "applicant_name": string,"application_id": string,"applied_at": string,"email": string,"handled_at": string,"items": string,"result": string,"shop_name": string
            }[]
                           },
"producer_list_hidden_page_photos":
{ Args: { "p_limit": number,"p_producer_id"?: string }; Returns: {
              "path": string,"producer_id": string
            }[]
                           },
"producer_list_open_applications":
{ Args: Record<PropertyKey, never>; Returns: {
              "applicant_name": string,"application_id": string,"applied_at": string,"email": string,"items": string,"shop_name": string
            }[]
                           },
"producer_list_open_invitations":
{ Args: Record<PropertyKey, never>; Returns: {
              "email": string,"invitation_id": string,"invited_at": string,"last_sent_at": string
            }[]
                           },
"producer_list_page_hide_records":
{ Args: { "p_producer_id": string }; Returns: {
              "action": string,"changed_at": string,"changed_by_email": string,"hidden_record_id": string,"id": string,"reason": string
            }[]
                           },
"producer_list_producers":
{ Args: Record<PropertyKey, never>; Returns: {
              "email": string,"page_fix_reported_at": string,"page_hidden": boolean,"producer_id": string,"producer_name": string,"removed_at": string,"role_granted_at": string,"stripe_payments_stopped_at": string
            }[]
                           },
"producer_list_public":
{ Args: { "p_limit": number,"p_offset": number }; Returns: {
              "display_name": string,"introduction_head": string,"offerings": string,"producer_id": string,"profile_photo_path": string,"total_count": number
            }[]
                           },
"producer_list_public_newest":
{ Args: { "p_limit": number }; Returns: {
              "display_name": string,"introduction_head": string,"offerings": string,"producer_id": string,"profile_photo_path": string
            }[]
                           },
"producer_list_unused_photos":
{ Args: { "p_limit": number }; Returns: string[]
                           },
"producer_lock_active_member":
{ Args: { "p_producer_id": string }; Returns: string
                           },
"producer_lock_signed_in_admin":
{ Args: { "p_auth_user_id": string,"p_session_id": string }; Returns: string
                           },
"producer_lock_signed_in_owner":
{ Args: { "p_auth_user_id": string,"p_session_id": string }; Returns: string
                           },
"producer_member_id":
{ Args: { "p_producer_id": string }; Returns: string
                           },
"producer_move_page_article":
{ Args: { "p_article_id": string,"p_position": number }; Returns: string
                           },
"producer_publish_page":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['CompositeTypes']["producer_page_publish_result"]
                          SetofOptions: {
        from: "*"
        to: "producer_page_publish_result"
        isOneToOne: true
        isSetofReturn: false
      } },
"producer_record_stripe_account":
{ Args: { "p_account_id": string,"p_producer_id": string }; Returns: string
                           },
"producer_reissue_invitation_link":
{ Args: { "p_expires_at": string,"p_link_id": string,"p_new_token_hash": string,"p_notification_id": string,"p_token_hash": string }; Returns: string
                           },
"producer_replace_hidden_page_photo":
{ Args: { "p_new_path": string,"p_old_path": string,"p_producer_id": string }; Returns: string
                           },
"producer_report_page_hide_fix":
{ Args: { "p_shown_hide_ids": (string)[] }; Returns: string
                           },
"producer_resend_invitation":
{ Args: { "p_auth_user_id": string,"p_expires_at": string,"p_invitation_id": string,"p_link_id": string,"p_notification_id": string,"p_session_id": string,"p_token_hash": string }; Returns: string
                           },
"producer_save_legal_notice":
{ Args: { "p_address_line": string,"p_building"?: string,"p_phone": string,"p_postal_code": string,"p_prefecture_code": number,"p_representative_name"?: string,"p_seller_name": string,"p_seller_type": string }; Returns: string
                           },
"producer_save_page_content":
{ Args: { "p_cover_photo_path"?: string,"p_display_name"?: string,"p_introduction"?: string,"p_offerings"?: string,"p_profile_photo_path"?: string }; Returns: string
                           },
"producer_save_shipping_origin":
{ Args: { "p_prefecture_code": number }; Returns: string
                           },
"producer_save_shop":
{ Args: { "p_business_hours"?: string,"p_closed_days"?: string,"p_facebook_url"?: string,"p_instagram_url"?: string,"p_line_url"?: string,"p_shop_address"?: string,"p_website_url"?: string,"p_x_url"?: string }; Returns: string
                           },
"producer_save_shop_closures":
{ Args: { "p_dates": (string)[],"p_weekdays": (number)[] }; Returns: string
                           },
"producer_save_yamato_credit_contract":
{ Args: { "p_has_contract": boolean }; Returns: string
                           },
"producer_search_public":
{ Args: { "p_keyword": string,"p_limit": number,"p_offset": number }; Returns: {
              "display_name": string,"introduction_head": string,"offerings": string,"producer_id": string,"profile_photo_path": string,"total_count": number
            }[]
                           },
"producer_send_invitation":
{ Args: { "p_auth_user_id": string,"p_email": string,"p_expires_at": string,"p_link_id": string,"p_notification_id": string,"p_session_id": string,"p_token_hash": string }; Returns: string
                           },
"producer_submit_application":
{ Args: { "p_applicant_name": string,"p_email": string,"p_items": string,"p_shop_name": string }; Returns: string
                           },
"producer_sync_stripe_account":
{ Args: { "p_deadline"?: string,"p_expected_version": number,"p_notification_id": string,"p_payments_enabled": boolean,"p_payouts_enabled"?: boolean,"p_producer_id": string,"p_requirements_due": boolean }; Returns: string
                           },
"producer_unpublish_page":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"producer_update_page_article":
{ Args: { "p_article_id": string,"p_body": string,"p_heading": string,"p_photo_path": string }; Returns: string
                           },
"product_admin_check":
{ Args: { "p_auth_user_id": string,"p_product_id": string,"p_session_id": string }; Returns: string
                           },
"product_admin_close_note":
{ Args: { "p_auth_user_id": string,"p_note_id": string,"p_product_id": string,"p_session_id": string }; Returns: string
                           },
"product_admin_close_report":
{ Args: { "p_auth_user_id": string,"p_product_id": string,"p_report_id": string,"p_session_id": string }; Returns: string
                           },
"product_admin_count_checks":
{ Args: Record<PropertyKey, never>; Returns: {
              "notes_edited": number,"unchecked": number
            }[]
                           },
"product_admin_count_fix_reported":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"product_admin_count_reported":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"product_admin_hide":
{ Args: { "p_auth_user_id": string,"p_product_id": string,"p_reason": string,"p_session_id": string }; Returns: Database["public"]['CompositeTypes']["product_hide_result"]
                          SetofOptions: {
        from: "*"
        to: "product_hide_result"
        isOneToOne: true
        isSetofReturn: false
      } },
"product_admin_list":
{ Args: { "p_keyword": string,"p_limit": number,"p_offset": number,"p_only_hidden": boolean,"p_producer_id": string }; Returns: {
              "edited_at": string,"hidden_at": string,"id": string,"name": string,"photo_path": string,"producer_id": string,"producer_name": string,"producer_removed": boolean,"sales_stopped": boolean,"status": string,"stock": number,"total_count": number
            }[]
                           },
"product_admin_list_check_records":
{ Args: { "p_product_id": string }; Returns: {
              "body": string,"closed_at": string,"closed_by_email": string,"edited_at": string,"kind": string,"note_id": string,"recorded_at": string,"recorded_by_email": string
            }[]
                           },
"product_admin_list_fix_reported":
{ Args: { "p_limit": number,"p_offset": number }; Returns: {
              "edited_at": string,"hidden_at": string,"id": string,"name": string,"photo_path": string,"producer_id": string,"producer_name": string,"producer_removed": boolean,"sales_stopped": boolean,"status": string,"stock": number,"total_count": number
            }[]
                           },
"product_admin_list_hide_records":
{ Args: { "p_product_id": string }; Returns: {
              "action": string,"changed_at": string,"changed_by_email": string,"hidden_record_id": string,"id": string,"reason": string
            }[]
                           },
"product_admin_list_open_hides":
{ Args: { "p_product_ids": (string)[] }; Returns: {
              "changed_at": string,"fix_reported_at": string,"id": string,"product_id": string,"reason": string,"unresolved_body": string,"unresolved_sent_at": string
            }[]
                           },
"product_admin_list_open_notes":
{ Args: { "p_limit": number,"p_offset": number,"p_only_edited": boolean }; Returns: {
              "body": string,"edited_at": string,"hidden_at": string,"id": string,"name": string,"photo_path": string,"producer_id": string,"producer_name": string,"producer_removed": boolean,"sales_stopped": boolean,"sent_at": string,"status": string,"stock": number,"total_count": number
            }[]
                           },
"product_admin_list_reported":
{ Args: { "p_limit": number,"p_offset": number }; Returns: {
              "edited_at": string,"hidden_at": string,"id": string,"name": string,"photo_path": string,"producer_id": string,"producer_name": string,"producer_removed": boolean,"sales_stopped": boolean,"status": string,"stock": number,"total_count": number
            }[]
                           },
"product_admin_list_reports":
{ Args: { "p_only_needed": boolean,"p_product_ids": (string)[] }; Returns: {
              "answer": string,"answer_due_on": string,"answer_reason": string,"answered_at": string,"body": string,"closed_at": string,"closed_by_email": string,"id": string,"kind": string,"needs_admin": boolean,"overdue": boolean,"product_id": string,"reported_at": string,"reporter_email": string
            }[]
                           },
"product_admin_list_unchecked":
{ Args: { "p_limit": number,"p_offset": number }; Returns: {
              "id": string,"name": string,"photo_path": string,"producer_id": string,"producer_name": string,"published_at": string,"sales_stopped": boolean,"stock": number,"total_count": number
            }[]
                           },
"product_admin_send_hide_unresolved":
{ Args: { "p_auth_user_id": string,"p_body": string,"p_fix_reported_at": string,"p_hide_record_id": string,"p_product_id": string,"p_session_id": string }; Returns: Database["public"]['CompositeTypes']["product_hide_result"]
                          SetofOptions: {
        from: "*"
        to: "product_hide_result"
        isOneToOne: true
        isSetofReturn: false
      } },
"product_admin_send_note":
{ Args: { "p_auth_user_id": string,"p_body": string,"p_product_id": string,"p_session_id": string }; Returns: Database["public"]['CompositeTypes']["product_admin_note_result"]
                          SetofOptions: {
        from: "*"
        to: "product_admin_note_result"
        isOneToOne: true
        isSetofReturn: false
      } },
"product_admin_unhide":
{ Args: { "p_auth_user_id": string,"p_hide_record_id": string,"p_product_id": string,"p_reason": string,"p_session_id": string }; Returns: Database["public"]['CompositeTypes']["product_hide_result"]
                          SetofOptions: {
        from: "*"
        to: "product_hide_result"
        isOneToOne: true
        isSetofReturn: false
      } },
"product_archive":
{ Args: { "p_product_id": string }; Returns: string
                           },
"product_copy":
{ Args: { "p_product_id": string }; Returns: Database["public"]['CompositeTypes']["product_save_result"]
                          SetofOptions: {
        from: "*"
        to: "product_save_result"
        isOneToOne: true
        isSetofReturn: false
      } },
"product_delete_draft":
{ Args: { "p_product_id": string }; Returns: string
                           },
"product_import_shipping_rate_table":
{ Args: { "p_auth_user_id": string,"p_checked_on": string,"p_cool_fees": Json,"p_intra_prefecture_rates": Json,"p_rates": Json,"p_session_id": string }; Returns: string
                           },
"product_list_hidden_photos":
{ Args: { "p_limit": number,"p_product_id"?: string }; Returns: {
              "path": string,"producer_id": string,"product_id": string
            }[]
                           },
"product_list_public":
{ Args: { "p_exclude_product_id": string,"p_limit": number,"p_offset": number,"p_only_available": boolean,"p_producer_id": string }; Returns: {
              "flat_shipping_fee": number,"fulfillment_method": string,"id": string,"name": string,"photo_path": string,"price": number,"producer_accepts_orders": boolean,"producer_id": string,"published_at": string,"regional_cool": boolean,"regional_size": number,"sales_stopped": boolean,"shipping_fee_type": string,"stock": number,"total_count": number,"unit_label": string
            }[]
                           },
"product_list_unused_photos":
{ Args: { "p_limit": number }; Returns: string[]
                           },
"product_publish":
{ Args: { "p_license_confirmed": boolean,"p_product_id": string }; Returns: string
                           },
"product_replace_hidden_photo":
{ Args: { "p_new_path": string,"p_old_path": string,"p_product_id": string }; Returns: string
                           },
"product_report_answer":
{ Args: { "p_answer": string,"p_reason"?: string,"p_report_id": string }; Returns: string
                           },
"product_report_check":
{ Args: { "p_product_id": string }; Returns: string
                           },
"product_report_hide_fix":
{ Args: { "p_product_id": string,"p_shown_hide_ids": (string)[] }; Returns: string
                           },
"product_report_send":
{ Args: { "p_body": string,"p_kind": string,"p_product_id": string }; Returns: Database["public"]['CompositeTypes']["product_report_result"]
                          SetofOptions: {
        from: "*"
        to: "product_report_result"
        isOneToOne: true
        isSetofReturn: false
      } },
"product_save":
{ Args: { "p_accepts_buyer_returns"?: boolean,"p_accepts_delivery_date": boolean,"p_cancellation_fee_percent"?: number,"p_delivery_days"?: number,"p_description"?: string,"p_expected_version"?: number,"p_flat_shipping_fee"?: number,"p_free_shipping_min_quantity"?: number,"p_fulfillment_method"?: string,"p_labeling"?: string,"p_max_quantity"?: number,"p_name"?: string,"p_no_hokkaido_okinawa": boolean,"p_order_answer_required": boolean,"p_order_question"?: string,"p_photo_paths"?: (string)[],"p_pickup_place"?: string,"p_preparation_days"?: number,"p_price"?: number,"p_product_id"?: string,"p_regional_cool"?: boolean,"p_regional_size"?: number,"p_return_fee"?: number,"p_same_day_order_deadline"?: string,"p_shipping_fee_type"?: string,"p_stock"?: number,"p_tax_rate"?: string,"p_unit_label"?: string }; Returns: Database["public"]['CompositeTypes']["product_save_result"]
                          SetofOptions: {
        from: "*"
        to: "product_save_result"
        isOneToOne: true
        isSetofReturn: false
      } },
"product_search_public":
{ Args: { "p_keyword": string,"p_limit": number,"p_offset": number }; Returns: {
              "flat_shipping_fee": number,"fulfillment_method": string,"id": string,"name": string,"photo_path": string,"price": number,"producer_accepts_orders": boolean,"producer_id": string,"published_at": string,"regional_cool": boolean,"regional_size": number,"sales_stopped": boolean,"shipping_fee_type": string,"stock": number,"total_count": number,"unit_label": string
            }[]
                           },
"product_set_sales_stop_note":
{ Args: { "p_note"?: string,"p_product_id": string }; Returns: string
                           },
"product_set_sales_stopped":
{ Args: { "p_note"?: string,"p_product_id": string,"p_stopped": boolean }; Returns: string
                           },
"product_shipping_rate_table":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"product_unarchive":
{ Args: { "p_product_id": string }; Returns: string
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            "account_login_status": {
                        "status": string | null,"account_kind": string | null
                      },"account_notification_recipient": {
                        "member_id": string | null,"admin_id": string | null
                      },"account_password_reset_claim": {
                        "status": string | null,"auth_user_id": string | null,"email": string | null,"account_kind": string | null
                      },"account_registration_target": {
                        "kind": string | null,"auth_user_id": string | null,"member_id": string | null,"admin_id": string | null
                      },"account_second_factor_completion": {
                        "status": string | null,"notification_ids": (string)[] | null
                      },"account_second_factor_link": {
                        "status": string | null,"auth_user_id": string | null
                      },"admin_account": {
                        "admin_id": string | null,"role": string | null,"removed_at": string | null
                      },"admin_home_carousel_slide_result": {
                        "status": string | null,"slide_id": string | null
                      },"admin_home_section_result": {
                        "status": string | null,"section_id": string | null
                      },"member_address_result": {
                        "status": string | null,"address_id": string | null
                      },"producer_invitation_link_check": {
                        "status": string | null,"email": string | null,"has_member": boolean | null
                      },"producer_page_hide_result": {
                        "status": string | null,"notification_ids": (string)[] | null
                      },"producer_page_publish_result": {
                        "status": string | null,"missing_fields": (string)[] | null
                      },"product_admin_note_result": {
                        "status": string | null,"notification_ids": (string)[] | null
                      },"product_hide_result": {
                        "status": string | null,"notification_ids": (string)[] | null
                      },"product_report_result": {
                        "status": string | null,"notification_ids": (string)[] | null
                      },"product_save_result": {
                        "status": string | null,"product_id": string | null,"version": number | null
                      }
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const
