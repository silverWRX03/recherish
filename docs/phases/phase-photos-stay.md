# Photos stay where they are: a box copies only what its keepsake shows

**Status:** approved on 2027-01-01 (Decided #62). All four steps are built; what is still open stands at the end. Measured in `docs/measurements/photos-stay.md`.
It changes Decided #10 (everything is copied into the box) and V6 (room on the disk).

The owner's words: "Was it smart to copy all the photos over into the project? If somebody has 100 gigs of pictures, that's crazy to duplicate."
And on not having every photo later: "People do not make these every day. By the time they do it again they probably will have a new PC. That's
OK, they aren't going to throw away those photos, so they should still be on the new PC. So they could add them again."

## What happens today

- **Everything tipped onto the table is copied whole,** whether the story shows it or not. Up to 600 KB of small copies for each photo are reckoned with
  on top. 100 GB of photos, some 25,000 at 4 MB, take up to 115 GB more.
- **The app asks over 5 GB, and stops when it doesn't fit.** So whoever has many photos and a full disk can't make a keepsake at all.
- **Nearly all of it is never shown.** A story of 8 minutes shows about 240 photos and movies, one of 45 minutes about 450: 1 to 2 GB of photos.

## What we would build

1. **Photos stay where they are.** They are read there, and never changed, moved or deleted. Nothing new to press and nothing to understand.
2. **The table shows every photo from a small copy,** as today, but a smaller one: the larger ones are made only for what the story shows
   or what somebody picks up.
3. **The box holds what the keepsake shows, whole.** It is copied in quietly once the story is told, and when something else comes into the story. So a
   keepsake plays, and can be saved again, when the folder it came from is long gone.
4. **Of a long video only what plays goes in,** with some room before and after it, so that the moment can still be moved a little. A short one goes in whole.
5. **From a stick or a camera card** the app offers to copy them all, as those get pulled out: "These are on a stick. Copy them in?"
6. **Gone is not lost.** When a folder was moved, or on a new PC, they press "Add Photos" and add it again. Each photo is known by what is in it, so
   none comes twice, and each is whole again in its old place, with its words on the back. Until then its small copy is shown.

## What is given up

- A photo that isn't in the keepsake can't be looked at large, or brought into the story, while its folder is gone.
- A box carried to another PC brings the photos of its keepsake, and only small copies of the others.
- A box is no backup of a family's photos. It never said it was, but until today it happened to be one.

## Small steps

| Step | What | Done when |
|---|---|---|
| 1 | Where each photo lies is remembered, and nothing is copied that needn't be | 13,000 made-up photos and movies are on the table, and the PC has lost no more room than their small copies take |
| 2 | What the keepsake shows is copied in, and a part of a long video | The folder is taken away, and the story still plays and is saved as a folder and as a video, the same as before |
| 3 | A folder that is gone, a stick that is pulled out, a new PC | Added again, every photo is whole in its old place and none is there twice |
| 4 | The words about room | Nobody is asked about gigabytes any more, except where a disk is really full |

## What has to be thought through

- **Where a photo lies is never written into the box.** A path often holds somebody's name, and a box is given away. It stays on this PC, in the app's own
  data, as the list of boxes does.
- **A photo may have been changed where it lies.** Its size and its date tell. Then it is looked at again, and if it is another picture now, the box keeps
  showing what it had and takes the new one as a new photo.
- **Two that are told to be one** still have to be read whole once, to know them by what is in them. Without writing them that should go faster than today.
- **Undo, "Another", another length, another theme:** each may bring in photos that aren't in the box yet. They are shown from their folder at once and copied
  behind it. Copies the story no longer shows are cleared away only when the same photo still lies where it came from.
- **Photos that are only online** (OneDrive, iCloud, Google Drive): asked about before they are downloaded, as today. For a small copy each has to be
  downloaded once.
- **In a downloaded zip** they stay in the zip, and are read from there.
- **Boxes that are there already** keep everything they have, and play as before. New photos in them follow the new way.
- **In "Settings → Advanced"** one line, "Copy every photo in", off. For whoever wants a box that holds everything.

## How it was built

- **Where a photo lies** is in the app's own data, one list for each box. `Library::original` (`crates/boxes/src/whole.rs`) is the only one that answers
  where a photo is whole: in the box, in its folder, or in a zip.
- **The story is copied in once a box has been left alone for a while, or is closed,** and the copying waits while a story plays (`keeping.rs`).
- **A movie that plays goes in whole up to 150 MB;** of a larger one each scene, with 15 seconds before and after it.
- **A movie that never plays is only its still.** In a very full box most movies lie beside the line. A saved keepsake leaves them out too.
- **What is soon gone is copied in at once:** photos under Windows' temporary folders, as out of a zip that was only looked into, and in the Recycle Bin.
  A USB drive is asked about like a stick.

## Still open

- **Copies the story no longer shows stay in the box.** Whoever tries many looks gathers some. Clearing them away is the one part that deletes
  something, so it comes by itself and with its own tests.
- **A real USB drive and a real camera card** have to be tried by somebody.
- **Closed within seconds, and the folder deleted at once:** then only small copies are there.
- **Photos that are only online** are asked about when they are added. If Windows puts them back online later, the story brings them down without asking again.
- **Uninstalled from the Store, Recherish forgets where photos lie.** The boxes stay, and adding the folder again makes them whole.

## Before the first release, or after

Before. It changes how a box lies on the disk, and that is easiest while only the owner's family has any.

## Not in this plan

- Hard links (one file in two folders that takes the room of one). They work only on the same drive, and an editor that saves over a photo
  would change the one in the box too (S1).
- Tidying, moving or deleting anybody's photos.
