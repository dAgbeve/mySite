---
layout: post
title: "A Bluetooth keyboard that works in the BIOS: building an open receiver"
description: How I got my HHKB to type through a small USB dongle, even in the BIOS, with nothing installed on the PC.
tags: [embedded, bluetooth, zephyr]
---

A Bluetooth keyboard lets you down at exactly the moments you need a keyboard most: in the
BIOS setup, in the boot menu, at a disk-encryption prompt. The PC's Bluetooth stack is not
running yet, so the keyboard has nobody to talk to.

Logitech solved this for its own devices with the Bolt receiver, a USB dongle that handles
the wireless part itself and presents itself to the PC as a plain USB keyboard. I wanted
the same thing for my HHKB Professional Hybrid Type-S, and I wanted it to be open. This
post is the story of how far that has got. The short version: the HHKB now types through
a small USB dongle, including in the BIOS, with nothing installed on the PC.

One thing to be clear about before going further: this is not a Bolt clone. It does not
speak Logitech's protocol. It works with ordinary Bluetooth LE keyboards.

## The idea

The receiver is two halves joined in the middle.

On the radio side, it acts as a Bluetooth LE *central*, the role a PC normally plays. It
finds the keyboard, pairs with it and receives its key reports.

On the USB side, it acts as a *boot-protocol* keyboard, the simple fixed format that every
BIOS understands.

For hardware I used Nordic's nRF52840 Dongle (PCA10059), which gives you a Bluetooth LE
radio, a USB port, one button and two LEDs. The software is built on the nRF Connect SDK
v3.4.3, which is Zephyr 4.4.2 plus Nordic's Bluetooth libraries.

## No debugger, only a bootloader

The first thing to know about this dongle is that it has no debug probe. Everything goes
through a USB bootloader that Nordic programs at the factory, and that shapes how you work
with it.

The application has to be linked to start at `0x1000`, after Nordic's boot record.
Fortunately the board files take care of that. The bootloader also does not accept a hex
file. It wants a zip with a checksum and a small header, so every flash is two commands:

```
nrfutil nrf5sdk-tools pkg generate --hw-version 52 --sd-req=0x00 \
    --application zephyr.hex --application-version 1 app.zip
nrfutil nrf5sdk-tools dfu usb-serial -pkg app.zip -p /dev/ttyACM0
```

And the only debug channel is a USB serial console that the application itself provides.
If the application hangs before USB is up, you see nothing at all.

Two things cost me time here. Running `nrfutil` with `sudo` fails, because its subcommands
are installed per user. And flashing while the application is still running fails with an
unhelpful Python traceback. The fix is to press RESET first, so that the bootloader is the
one listening.

## Can the dongle even hear the keyboard?

Before writing any code of my own, I flashed Zephyr's `observer` sample, which prints every
Bluetooth advertisement in range. The HHKB did not appear, even though it was in pairing
mode.

The reason was simple once I found it. The keyboard was still connected to my PC's own
Bluetooth on that slot, and a connected keyboard does not advertise. As soon as I switched
to a free slot it showed up, advertising the HID service.

## Pairing: three failures, three lessons

Nordic's `central_hids` sample connects to a HID device and prints its reports, which is
exactly the starting point I needed. With the HHKB it failed three times, each time for a
different reason.

The first was **"Security failed, err 4."** By default the SDK accepts only the modern
pairing method, LE Secure Connections. A debug log of the pairing exchange showed the HHKB
asking for bonding and a passkey, but not for Secure Connections. It needs the older LE
Legacy pairing, so that restriction had to go:

```
CONFIG_BT_SMP_SC_PAIR_ONLY=n
```

The second was **a timeout after exactly 30 seconds**. The HHKB declares itself "keyboard
only", which means the dongle must show a six-digit passkey and the user types it on the
HHKB, followed by Enter. I had not typed it.

The third was **"No space for new attribute."** Discovering the keyboard's HID service
needs room for every attribute it finds, and the default is 35. The HHKB has more:

```
CONFIG_BT_GATT_DM_MAX_ATTRS=100
```

After that, the reports came in, and with them a useful surprise. The HHKB sends ordinary
keys as report 1, already in the 8-byte layout of a USB boot keyboard: one byte of
modifiers, one reserved byte and six key codes. No translation needed.

## The USB side

Zephyr's newer USB device stack makes the keyboard interface short work. A devicetree node
marks it as a boot-protocol keyboard, and a handful of callbacks answer the requests a BIOS
sends, such as "use the boot protocol".

One detail shaped the code. Submitting a report blocks until the PC has collected it, and
Bluetooth callbacks must not block. So reports go into a message queue, and a small
dedicated thread feeds them to USB. With the two halves joined, a key press travels like
this:

```
keyboard --Bluetooth--> report_received -> forward_keys -> usb_kbd_send
         --message queue--> tx_thread_fn --USB--> PC
```

At this point I was typing through the dongle.

## Making it stand on its own

A receiver that needs a serial console to pair is not much of a receiver, so the next
round of work was about removing that dependency.

The dongle now ignores every keyboard it does not know. Holding the button for three
seconds opens a pairing window: for 60 seconds it accepts a new keyboard, with the blue LED
blinking.

The passkey was the fun part. The dongle has no display, but it *is* a USB keyboard. So it
types the six digits into whatever text field has focus on the PC, and you read them there.

There is also a release build, where one extra config file drops the serial console and
all logging, so the PC sees a keyboard and nothing else. And a key press now asks a
suspended PC to wake up.

Reading the SDK source for the pairing window turned up something I would not have
guessed. In this SDK version, a key from Legacy passkey pairing is stored as
"unauthenticated", and the stack will start a fresh pairing if a device at a known address
asks for one. Trusting "a known address that encrypts the link" was therefore not enough.
The application now refuses every pairing attempt outside the window, and refuses devices
that cannot take a passkey.

## Media keys

The volume keys did nothing. They are not part of the keyboard report: the HHKB sends them
in separate one-byte reports, and the dongle had no USB interface to carry them anyway.

The fix has two parts. A second USB interface carries "consumer control" keys. And because
every keyboard packs its media keys differently, the dongle reads the keyboard's own
description of its reports, the *report map*, after connecting, and works out which bit
means which key.

The HHKB happened to be plugged in by cable as well, which let me test the map reader on
the PC against the keyboard's real USB descriptor before flashing anything. It found 17
media keys there.

On the dongle, the first attempt failed with "out of memory". The Bluetooth stack allows
five requests to the keyboard to be under way at once. The five report subscriptions had
taken all five, and my request for the report map arrived in the same instant. It now waits
100 ms and retries.

## More than one keyboard

The latest step: the dongle remembers up to four keyboards, with one connected at a time.
When a fifth is paired, the one that has gone unused for longest is dropped. That rule also
tidies up after the HHKB, which shows a new address each time a slot is put into pairing
mode and so leaves stale entries behind.

## Where it stands

So far I have tested the following on real hardware:

- typing on the PC, and in the BIOS;
- all media keys;
- pairing from scratch with the typed passkey;
- reconnecting on its own, also after reflashing;
- waking the PC from sleep;
- two HHKB slots paired as two keyboards, both reconnecting.

Two things are not tested yet. One is the release build on the dongle: it compiles, but the
BIOS test used the development build. The other is the time from power-on to the first
working key.

There were also two things that looked like bugs and were not. The PC woke up straight
after suspending, and I blamed the dongle; the kernel's wake-up counters showed it was the
receiver of my wireless mouse. And I wanted the bootloader button to need a long press,
which the application cannot do. That button is the chip's reset pin, and the bootloader
decides before the application runs.

## What is next

The list for the next rounds:

- several keyboards connected and typing at the same time;
- a mouse interface;
- proper USB IDs, since the current ones are Zephyr's sample IDs;
- a bootloader of my own, which needs a debug probe to install safely.

The firmware is about 233 KB with the console and 194 KB without, on a chip with 1 MB of
flash. The code, a setup guide and a call graph are in the
[`km_dongle` folder of my embedded_projects repository](https://github.com/dAgbeve/embedded_projects/tree/HEAD/km_dongle).
