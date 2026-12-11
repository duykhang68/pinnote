#!/usr/bin/env python3
"""Build the NetLog Forward iOS shortcut (Send Email, recipient prefilled).

Structure follows the current Shortcuts serialization:
- To:    WFSendEmailActionToRecipients (WFContactFieldValue, EntryType 2,
         SerializedEntry {"link.contentkit.emailaddress": <to>})
- Subject: "NetLog: " + Shortcut Input (ExtensionInput attachment at {8, 1})
- Body/attachments: WFSendEmailActionInputAttachments = ExtensionInput

Usage:
    python3 scripts/build-netlog-forward-shortcut.py [--to EMAIL] [--output PATH]
    shortcuts sign --mode anyone --input <unsigned> --output "NetLog Forward.shortcut"

The signed file imports on iPhone by tapping it (AirDrop / Files).
When run with no input from the Shortcuts home screen it asks for text
(WFWorkflowNoInputBehaviorAskForInput); from Pushcut it receives the
notification text as Shortcut Input.
"""

import argparse
import plistlib
import uuid

PLACEHOLDER = "\ufffc"


def build_shortcut(recipient: str) -> dict:
    return {
        "WFQuickActionSurfaces": [],
        "WFWorkflowActions": [
            {
                "WFWorkflowActionIdentifier": "is.workflow.actions.sendemail",
                "WFWorkflowActionParameters": {
                    "UUID": str(uuid.uuid4()).upper(),
                    "WFSendEmailActionInputAttachments": {
                        "Value": {"Type": "ExtensionInput"},
                        "WFSerializationType": "WFTextTokenAttachment",
                    },
                    "WFSendEmailActionShowComposeSheet": False,
                    "WFSendEmailActionSubject": {
                        "Value": {
                            "attachmentsByRange": {
                                "{8, 1}": {"Type": "ExtensionInput"}
                            },
                            "string": "NetLog: " + PLACEHOLDER,
                        },
                        "WFSerializationType": "WFTextTokenString",
                    },
                    "WFSendEmailActionToRecipients": {
                        "Value": {
                            "WFContactFieldValues": [
                                {
                                    "EntryType": 2,
                                    "SerializedEntry": {
                                        "link.contentkit.emailaddress": recipient
                                    },
                                }
                            ]
                        },
                        "WFSerializationType": "WFContactFieldValue",
                    },
                },
            }
        ],
        "WFWorkflowClientVersion": "2605.0.5",
        "WFWorkflowHasOutputFallback": False,
        "WFWorkflowHasShortcutInputVariables": True,
        "WFWorkflowIcon": {
            "WFWorkflowIconGlyphNumber": 59771,
            "WFWorkflowIconStartColor": 4282601983,
        },
        "WFWorkflowImportQuestions": [],
        "WFWorkflowInputContentItemClasses": [
            "WFStringContentItem",
            "WFRichTextContentItem",
            "WFGenericFileContentItem",
        ],
        "WFWorkflowMinimumClientVersion": 900,
        "WFWorkflowMinimumClientVersionString": "900",
        "WFWorkflowNoInputBehavior": {
            "Name": "WFWorkflowNoInputBehaviorAskForInput",
            "Parameters": {"ItemClass": "WFStringContentItem"},
        },
        "WFWorkflowOutputContentItemClasses": [],
        "WFWorkflowTypes": ["ActionExtension"],
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--to", default="tamsudev.com@gmail.com", help="Recipient email")
    parser.add_argument(
        "--output",
        default="NetLog Forward.unsigned.shortcut",
        help="Unsigned .shortcut output path",
    )
    args = parser.parse_args()

    data = plistlib.dumps(build_shortcut(args.to), fmt=plistlib.FMT_BINARY, sort_keys=False)
    with open(args.output, "wb") as fh:
        fh.write(data)
    print(f"wrote {args.output} ({len(data)} bytes, to={args.to})")
    print("next: shortcuts sign --mode anyone "
          f"--input \"{args.output}\" --output \"NetLog Forward.shortcut\"")


if __name__ == "__main__":
    main()
