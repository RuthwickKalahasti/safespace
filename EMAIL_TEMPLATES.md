# EmailJS templates

Create two templates in EmailJS (Email Templates > Create New). In each template's settings set
**To Email** = `{{to_email}}` and **Subject** = `{{subject}}`. Then paste the body below.

## 1. Owner template ("New session registered") -> `ownerTemplateId`

```
New SafeSpace session registered

Name:          {{name}}
Contact:       {{contact}} ({{contact_type}})
Meeting type:  {{meeting_type}}
Mode:          {{mode}}
Meet at:       {{location}}
Session:       {{session}}
Language:      {{language}}
Date & time:   {{date}}, {{time}}
Topic:         {{topic}}
Amount:        {{amount}}
Note:          {{note}}

Booking ID: {{booking_id}}
Open the Listener Inbox: {{site_url}}/#admin
```

## 2. Client template ("Session confirmed") -> `clientTemplateId`

Used three times: right after booking, when you click "Mark Paid & Confirmed", and on reschedule.
`{{status_line}}` changes for each.

```
Hi {{name}},

{{status_line}}

Booking ID:   {{booking_id}}
Session:      {{session}}
Type:         {{meeting_type}} · {{mode}}
Language:     {{language}}
Date & time:  {{date}}, {{time}}
Amount:       {{amount}}

Check status or request a reschedule: {{site_url}}/#check
Free reschedule up to 2 hours before your slot. Nothing is recorded.

Warmly,
{{owner_name}}

This is peer support and active listening, not a substitute for licensed medical, clinical or psychiatric care.
In crisis? Tele-MANAS (free, 24x7): 14416 or 1-800-891-4416. Emergency: 112.
```
