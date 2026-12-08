# PRELOGIN `/drs-data` sample payloads

Service: `icic-drs-ui-service`  
Base path: `/icic-drs-ui-service/api/v1/drs/ui/drs-data`  
Header: `X-LOB: R` (or `G`)

Sample case used below:

| Field | Value |
|-------|--------|
| `preloginId` | `85c5a91a-d8bb-49e5-b575-605b29041b26` |
| Customer 1 | `4cf68656-c079-44ac-9915-bc39ea82b87e` (Shriram Yadav Ghotekar) |
| Customer 2 | `34a7dcf5-6d2d-42a3-a584-006f9a74316b` (Purva Shriram Ghotekar) |

Notes:

- `commonSection` is always empty for PRELOGIN.
- Decision and requirements are **per customer** on `membersDetails[]`.
- `customerDetailId` is required on decision and requirement rows for save.
- Root `sections` is **not** required on PUT when `data` is fetch-shaped.
- `medicalDecision` appears only when approval requires medical; this sample case is finance-only (`approvalRequired: "Finance"`).

---

## 1. Fetch

### Request

`POST /icic-drs-ui-service/api/v1/drs/ui/drs-data`

```json
{
  "applicationNo": "",
  "screenType": "PRELOGIN",
  "businessType": "RETAIL",
  "preloginId": "85c5a91a-d8bb-49e5-b575-605b29041b26"
}
```

### Response (trimmed)

```json
{
  "success": true,
  "data": {
    "applicationNo": "345679809789000",
    "preloginId": "85c5a91a-d8bb-49e5-b575-605b29041b26",
    "caseType": "individual",
    "screenType": "PRELOGIN",
    "businessType": "RETAIL",
    "commonSection": [],
    "membersDetails": [
      {
        "customerDetailId": "4cf68656-c079-44ac-9915-bc39ea82b87e",
        "memberType": "lifeassured1",
        "memberKey": "lifeAssured1",
        "name": "Shriram Yadav Ghotekar",
        "rowDetails": [
          {
            "id": 0,
            "fields": [
              { "name": "Name", "value": "Shriram Yadav Ghotekar" },
              { "name": "Pre Login ID", "value": "85c5a91a-d8bb-49e5-b575-605b29041b26" }
            ]
          }
        ],
        "cardDetails": [],
        "sections": [
          {
            "name": "preloginDecision",
            "label": "Decision details",
            "value": {
              "customerDetailId": "4cf68656-c079-44ac-9915-bc39ea82b87e",
              "approvalRequired": "Finance",
              "financialDecision": "Accept",
              "uwRemarks": "updated remarks"
            }
          },
          {
            "name": "requirementManagement",
            "label": "Requirement Management",
            "columns": [
              { "key": "status", "header": "Status" },
              { "key": "fupCode", "header": "FUP Code" },
              { "key": "extraRemarks", "header": "Extra Remarks" }
            ],
            "rows": [
              {
                "requirementId": 6,
                "customerDetailId": "4cf68656-c079-44ac-9915-bc39ea82b87e",
                "status": "Pending",
                "category": "KYC",
                "fupCode": "AADHAR",
                "extraRemarks": "Need clearer Aadhaar copy",
                "description": "Need clearer Aadhaar copy"
              },
              {
                "requirementId": 4,
                "customerDetailId": "4cf68656-c079-44ac-9915-bc39ea82b87e",
                "status": "Accept",
                "category": "KYC",
                "fupCode": "PAN",
                "extraRemarks": "Shriram PAN updated"
              }
            ]
          }
        ],
        "subSections": [
          {
            "name": "applicantProfile",
            "label": "Applicant Profile",
            "value": {
              "customerDetailId": "4cf68656-c079-44ac-9915-bc39ea82b87e",
              "personal": {
                "name": "Shriram Yadav Ghotekar",
                "gender": "Male",
                "occupation": "Software Engineer"
              },
              "medical": {
                "pastMedicalHistory": "",
                "currentMedicalHistory": "",
                "medicalRemarks": ""
              },
              "decision": {
                "customerDetailId": "4cf68656-c079-44ac-9915-bc39ea82b87e",
                "approvalRequired": "Finance",
                "financialDecision": "Accept",
                "uwRemarks": "updated remarks"
              }
            }
          },
          {
            "name": "viewDocuments",
            "label": "View Documents",
            "value": {}
          },
          {
            "name": "previousPolicies",
            "label": "Previous Policies",
            "value": {
              "existing": [],
              "simultaneous": []
            }
          }
        ],
        "sectionType": ["Header", "Section", "quickLinks"]
      },
      {
        "customerDetailId": "34a7dcf5-6d2d-42a3-a584-006f9a74316b",
        "memberType": "lifeassured2",
        "memberKey": "lifeAssured2",
        "name": "Purva Shriram Ghotekar",
        "rowDetails": [],
        "cardDetails": [],
        "sections": [
          {
            "name": "preloginDecision",
            "label": "Decision details",
            "value": {
              "customerDetailId": "34a7dcf5-6d2d-42a3-a584-006f9a74316b",
              "approvalRequired": "Finance",
              "financialDecision": "Accept",
              "uwRemarks": "Purva finance accept - smoke update"
            }
          },
          {
            "name": "requirementManagement",
            "label": "Requirement Management",
            "columns": [
              { "key": "status", "header": "Status" },
              { "key": "fupCode", "header": "FUP Code" }
            ],
            "rows": [
              {
                "requirementId": 5,
                "customerDetailId": "34a7dcf5-6d2d-42a3-a584-006f9a74316b",
                "status": "Waived",
                "category": "KYC",
                "fupCode": "AGE",
                "extraRemarks": "Purva AGE updated"
              }
            ]
          }
        ],
        "subSections": [],
        "sectionType": ["Header", "Section", "quickLinks"]
      }
    ]
  }
}
```

Where to read requirements on fetch:

`data.membersDetails[].sections` → `name = "requirementManagement"` → `rows`

---

## 2. Update decision

### Request

`PUT /icic-drs-ui-service/api/v1/drs/ui/drs-data`

```json
{
  "preloginId": "85c5a91a-d8bb-49e5-b575-605b29041b26",
  "screenType": "PRELOGIN",
  "businessType": "RETAIL",
  "userId": "uw.user",
  "data": {
    "membersDetails": [
      {
        "customerDetailId": "4cf68656-c079-44ac-9915-bc39ea82b87e",
        "sections": [
          {
            "name": "preloginDecision",
            "value": {
              "customerDetailId": "4cf68656-c079-44ac-9915-bc39ea82b87e",
              "financialDecision": "Refer",
              "uwRemarks": "Shriram finance refer - updated"
            }
          }
        ]
      }
    ]
  }
}
```

### Response (relevant part)

Same shape as fetch. Decision for that customer:

```json
{
  "name": "preloginDecision",
  "label": "Decision details",
  "value": {
    "customerDetailId": "4cf68656-c079-44ac-9915-bc39ea82b87e",
    "approvalRequired": "Finance",
    "financialDecision": "Refer",
    "uwRemarks": "Shriram finance refer - updated"
  }
}
```

If medical is also required by approval, include `medicalDecision` in the request `value` and it will appear in the response.

---

## 3. Add requirement

### Request

`PUT /icic-drs-ui-service/api/v1/drs/ui/drs-data`

Omit `requirementId` to insert.

```json
{
  "preloginId": "85c5a91a-d8bb-49e5-b575-605b29041b26",
  "screenType": "PRELOGIN",
  "businessType": "RETAIL",
  "userId": "uw.user",
  "data": {
    "membersDetails": [
      {
        "customerDetailId": "4cf68656-c079-44ac-9915-bc39ea82b87e",
        "sections": [
          {
            "name": "requirementManagement",
            "rows": [
              {
                "customerDetailId": "4cf68656-c079-44ac-9915-bc39ea82b87e",
                "fupCode": "AADHAR",
                "status": "Pending",
                "category": "KYC",
                "extraRemarks": "Need clearer Aadhaar copy"
              }
            ]
          }
        ]
      }
    ]
  }
}
```

### Response (relevant part)

```json
{
  "name": "requirementManagement",
  "label": "Requirement Management",
  "rows": [
    {
      "requirementId": 6,
      "customerDetailId": "4cf68656-c079-44ac-9915-bc39ea82b87e",
      "status": "Pending",
      "category": "KYC",
      "fupCode": "AADHAR",
      "extraRemarks": "Need clearer Aadhaar copy",
      "description": "Need clearer Aadhaar copy"
    }
  ]
}
```

---

## 4. Update requirement

### Request

`PUT /icic-drs-ui-service/api/v1/drs/ui/drs-data`

Include `requirementId` to update.

```json
{
  "preloginId": "85c5a91a-d8bb-49e5-b575-605b29041b26",
  "screenType": "PRELOGIN",
  "businessType": "RETAIL",
  "userId": "uw.user",
  "data": {
    "membersDetails": [
      {
        "customerDetailId": "4cf68656-c079-44ac-9915-bc39ea82b87e",
        "sections": [
          {
            "name": "requirementManagement",
            "rows": [
              {
                "customerDetailId": "4cf68656-c079-44ac-9915-bc39ea82b87e",
                "requirementId": 6,
                "fupCode": "AADHAR",
                "status": "Accept",
                "extraRemarks": "Aadhaar verified"
              }
            ]
          }
        ]
      }
    ]
  }
}
```

### Response (relevant part)

```json
{
  "name": "requirementManagement",
  "label": "Requirement Management",
  "rows": [
    {
      "requirementId": 6,
      "customerDetailId": "4cf68656-c079-44ac-9915-bc39ea82b87e",
      "status": "Accept",
      "fupCode": "AADHAR",
      "extraRemarks": "Aadhaar verified",
      "description": "Aadhaar verified"
    }
  ]
}
```

---

## 5. Combined update (decision + requirement)

```json
{
  "preloginId": "85c5a91a-d8bb-49e5-b575-605b29041b26",
  "screenType": "PRELOGIN",
  "businessType": "RETAIL",
  "userId": "uw.user",
  "data": {
    "membersDetails": [
      {
        "customerDetailId": "4cf68656-c079-44ac-9915-bc39ea82b87e",
        "sections": [
          {
            "name": "preloginDecision",
            "value": {
              "customerDetailId": "4cf68656-c079-44ac-9915-bc39ea82b87e",
              "financialDecision": "Accept",
              "uwRemarks": "ok"
            }
          },
          {
            "name": "requirementManagement",
            "rows": [
              {
                "customerDetailId": "4cf68656-c079-44ac-9915-bc39ea82b87e",
                "requirementId": 4,
                "fupCode": "PAN",
                "status": "Accept",
                "extraRemarks": "PAN updated"
              }
            ]
          }
        ]
      }
    ]
  }
}
```

PUT response is the full PRELOGIN fetch body again (`success` + `data` with all members).
