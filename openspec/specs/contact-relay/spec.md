# contact-relay Specification

## Purpose
Lets visitors write to implementations that opt in, through a form the Atlas relays by email, so neither the site's contact address nor the sender's is ever shown, with confirmation and limits to keep spam out.

## Requirements

### Requirement: Contact only where it is turned on
A marker SHALL accept messages only when its `contact` field is on and its private row has a contact email. `atlas.json` SHALL mark each marker whose `contact` is on, and SHALL contain no contact address or name. Contact SHALL be off for every marker until an owner, editor or admin turns it on, including markers migrated from Atlas 2.0 with a contact email.

#### Scenario: Migrated marker with a contact email
- **WHEN** a marker migrated from 2.0 has a contact email and its `contact` field is blank
- **THEN** its details show no Contact button and the service refuses messages for it

#### Scenario: Contact on in the snapshot
- **WHEN** a marker's `contact` is on and a publish runs
- **THEN** its entry in `atlas.json` says it accepts messages, and no file contains its contact email

#### Scenario: Turned on in the sheet without an address
- **WHEN** an admin turns `contact` on in the sheet for a marker with no contact email, and a visitor sends a message
- **THEN** the message is refused with "This site isn't taking messages right now", and nothing is sent

### Requirement: Contact from the marker details
The details of a marker that accepts messages SHALL show a Contact button. It SHALL open a form for the marker, titled with its name, asking for the sender's name and a message. A visitor who isn't signed in SHALL also be asked for their email address. Closing the form SHALL return to the details.

#### Scenario: Signed-in visitor opens the form
- **WHEN** a signed-in person presses Contact on a marker
- **THEN** the form asks for their name, filled in from their OpenMRS ID, and a message, and says replies will go to the email on their OpenMRS ID

#### Scenario: Anonymous visitor opens the form
- **WHEN** a visitor who isn't signed in presses Contact
- **THEN** the form asks for their name, email address and message, and says it will email them a link to confirm the address before the message is sent

#### Scenario: Closed site
- **WHEN** a marker is closed and its `contact` is on
- **THEN** its details show the Contact button, as people may still want to reach it

### Requirement: Message rules
A name SHALL be 1 to 100 characters, and a message 10 to 2,000 characters. An email address SHALL look like one and be at most 320 characters. Messages SHALL be sent as plain text and never rendered as markup. The form SHALL have a field hidden from people; a request that fills it SHALL be answered as if sent, and nothing sent.

#### Scenario: Message too long
- **WHEN** a person sends a 2,001 character message
- **THEN** it is refused with "Your message must be 2,000 characters or fewer", and the form keeps what was typed

#### Scenario: Markup in a message
- **WHEN** a message contains `<a href="…">click</a>`
- **THEN** the recipient's email shows that text literally, with no link made from the tag

#### Scenario: Hidden field filled
- **WHEN** a request fills the hidden field
- **THEN** the sender is told the message was sent, nothing is emailed, and `messages` records it as `trapped`

### Requirement: Signed-in senders
A signed-in person's message SHALL be delivered when they send it, with replies going to the email on their OpenMRS ID. A person whose OpenMRS ID has no email SHALL be asked to sign out and confirm an address instead.

#### Scenario: Signed-in send
- **WHEN** a signed-in person sends a valid message
- **THEN** the recipient gets it at once, with Reply-To set to the email on their OpenMRS ID, and the form says "Message sent"

### Requirement: Confirming an address
A visitor who isn't signed in SHALL be emailed a link that is good for 10 minutes and for one use. Opening it SHALL show the marker's name and the message, with a "Send my message" button; only pressing the button SHALL deliver it. An expired or used link SHALL say so and deliver nothing. An unconfirmed message SHALL be kept for no more than 10 minutes, and never in the sheet.

#### Scenario: Confirmed in time
- **WHEN** a visitor sends a message, opens the emailed link 3 minutes later and presses "Send my message"
- **THEN** the recipient gets the message with Reply-To set to the visitor's address, and the page says "Message sent"

#### Scenario: Link opened by a mail scanner
- **WHEN** a mail server's scanner opens the link but never presses the button
- **THEN** nothing is delivered

#### Scenario: Too late
- **WHEN** a visitor opens the link 11 minutes after sending
- **THEN** the page says the link has expired and offers to write the message again, and nothing is delivered

#### Scenario: Used twice
- **WHEN** a visitor presses "Send my message" a second time from the same link
- **THEN** the page says the message was already sent, and no second email goes out

### Requirement: The relayed email
The message SHALL go to the marker's contact email, from the Atlas sender, with Reply-To set to the sender's confirmed address. Its subject SHALL name the marker. It SHALL give the sender's name and say how their address was confirmed. It SHALL say the Atlas doesn't check what senders write, and how to stop messages.

#### Scenario: What the recipient sees
- **WHEN** Ana, signed in, writes to "Kisumu Clinic"
- **THEN** the email's subject is "Message about Kisumu Clinic from the OpenMRS Atlas". It begins "Ana (OpenMRS ID: ana) wrote:", followed by the message, and ends by saying how an owner or editor turns messages off

#### Scenario: Recipient replies
- **WHEN** the recipient presses Reply
- **THEN** their reply is addressed to Ana's email, not to the Atlas

### Requirement: Addresses stay hidden
The marker's contact email SHALL never appear in any page, response, file or log available to a sender or visitor. A sender's email SHALL go only into the email to the recipient. Neither address SHALL be written to the sheet or to logs.

#### Scenario: Sender learns nothing
- **WHEN** a person sends a message and inspects every response the Atlas gave them
- **THEN** none contains the marker's contact email or contact name

### Requirement: Limits on sending
Each UTC day, the Atlas SHALL send at most:
- 10 messages for one signed-in person;
- 3 confirmation emails to one address, and so 3 messages from it;
- 20 messages to one marker.

Across everyone, it SHALL send at most 100 confirmation emails an hour. A refused request SHALL say when to try again, and keep the form as typed.

#### Scenario: Confirmation flood
- **WHEN** someone asks for a fourth confirmation email to the same address on one day
- **THEN** no email is sent, and they are told they can try again tomorrow

#### Scenario: Busy marker
- **WHEN** a marker has received 20 messages today and a 21st is sent
- **THEN** it is refused with "This site has had a lot of messages today. Try again tomorrow."

### Requirement: Messages are recorded without content
Each message sent, trapped or refused for the marker's limit SHALL add a row to `messages`, giving:
- the marker id;
- the time;
- the sender's OpenMRS ID, or blank for a confirmed address;
- the result: `sent`, `withheld`, `failed`, `trapped` or `limited`.

No row SHALL hold an email address, a name or the message. The tab SHALL never be published.

#### Scenario: Admin reviews volume
- **WHEN** an admin opens `messages`
- **THEN** they see when each marker was written to and by whom, if the sender was signed in, but no addresses or message text

### Requirement: Held-back email is reported
When the email allowlist holds back a confirmation email or a relayed message, the sender SHALL be told that this copy of the Atlas only emails listed addresses and nothing was sent. They SHALL NOT be told to check their email or that the message was sent. A held-back confirmation SHALL keep no pending message and use none of the address's daily confirmations.

#### Scenario: Unlisted visitor on staging
- **WHEN** a visitor whose address isn't on staging's allowlist asks to send a message
- **THEN** the form says no email was sent because the address isn't on the test site's list, and doesn't say to check their email

#### Scenario: Unlisted recipient on staging
- **WHEN** a signed-in person writes to a marker whose contact email isn't on staging's allowlist
- **THEN** the form says the message wasn't delivered because this test copy only emails listed addresses, and `messages` records it as `withheld`
