#!/usr/bin/env bash
# Builds Recherish's own FFmpeg for Windows, on Ubuntu 24.04 (docs/phases/phase-2.md, L4).
#
#   ffmpeg/build.sh <a folder to work in> <a folder for what comes out>
#
# The first folder keeps the packages as they were downloaded: they are the source that has to be
# published beside anything with this FFmpeg in it.
set -euo pipefail

recipe=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$1" "$2"
work=$(cd "$1" && pwd)
out=$(cd "$2" && pwd)
host=x86_64-w64-mingw32
packages=$work/packages
made=$work/made
jobs=$(nproc)

# ---- The sources, each checked --------------------------------------------------------------------

rm -rf "$work/build" "$made"
mkdir -p "$packages" "$work/build" "$made/lib"

declare -A version
while read -r name number _license sha url; do
  [[ -z $name || $name == \#* ]] && continue
  file=$packages/$(basename "$url")
  [[ -f $file ]] || curl -fsSL --retry 3 -o "$file" "$url"
  echo "$sha  $file" | sha256sum --check --quiet
  if [[ $name == ffmpeg ]]; then
    [[ -f $file.asc ]] || curl -fsSL --retry 3 -o "$file.asc" "$url.asc"
    gpg --batch --yes --dearmor -o "$work/key.gpg" "$recipe/release-key.asc"
    gpgv --quiet --keyring "$work/key.gpg" "$file.asc" "$file"
  fi
  version[$name]=$number
  mkdir "$work/build/$name"
  tar -xf "$file" -C "$work/build/$name" --strip-components=1
done < "$recipe/sources.txt"

# ---- The same bytes every time --------------------------------------------------------------------

# No dates and no folder names of the machine it was built on.
export SOURCE_DATE_EPOCH=1795132800 # 2026-11-20, FFmpeg 9.1
export LC_ALL=C TZ=UTC
flags="-O2 -ffile-prefix-map=$work=."
link="-static-libgcc -Wl,--no-insert-timestamp -Wl,--dynamicbase -Wl,--nxcompat -Wl,--high-entropy-va"

# The compiler's own libraries go inside: only their static halves are here, and this folder is
# looked in first.
for lib in libstdc++.a libwinpthread.a libpthread.a; do
  cp "$($host-g++-posix -print-file-name=$lib)" "$made/lib/"
done

export PKG_CONFIG_LIBDIR=$made/lib/pkgconfig PKG_CONFIG_PATH=

# ---- The three libraries --------------------------------------------------------------------------

cd "$work/build/dav1d"
cat > cross.txt <<END
[binaries]
c = '$host-gcc-posix'
ar = '$host-ar'
strip = '$host-strip'
windres = '$host-windres'
[built-in options]
c_args = [$(printf "'%s'," $flags)]
[host_machine]
system = 'windows'
cpu_family = 'x86_64'
cpu = 'x86_64'
endian = 'little'
END
meson setup made --cross-file cross.txt --prefix="$made" --libdir=lib --buildtype=release \
  --default-library=static -Denable_tools=false -Denable_tests=false
ninja -C made install

cd "$work/build/x264"
CC=$host-gcc-posix ./configure --host=$host --cross-prefix=$host- --prefix="$made" \
  --enable-static --disable-cli --disable-opencl --chroma-format=420 --extra-cflags="$flags"
make -j"$jobs" install

cd "$work/build/zimg"
./autogen.sh
./configure --host=$host --prefix="$made" --enable-static --disable-shared \
  CC=$host-gcc-posix CXX=$host-g++-posix CFLAGS="$flags" CXXFLAGS="$flags"
make -j"$jobs" install

# ---- FFmpeg ---------------------------------------------------------------------------------------

# One option for each name, as FFmpeg only complains about an option when it knows none of its names.
each() { local what=$1; shift; printf -- "--$what=%s\n" "$@"; }

# It opens every kind of movie and sound FFmpeg knows, but not the kinds that are only a list of other
# files: a movie someone was sent must not be able to have others opened.
never_opened=(hls dash imf concat webm_dash_manifest sdp rtsp)
# It makes few: TV video, stills, and sound for the beats (the first line), and the old kinds the tests
# need stand-ins of (the second).
makes=(libx264 aac mjpeg bmp rawvideo wrapped_avframe pcm_s16le pcm_f32le
  mpeg1video mpeg2video mpeg4 msmpeg4v3 wmv2 h263 h263p dvvideo prores_ks mp2 ac3 wmav2 adpcm_ima_wav)
writes=(mp4 mov image2 image2pipe null rawvideo wav pcm_s16le pcm_f32le framemd5 md5
  avi mpegts mpeg2vob dv asf tgp matroska)

cd "$work/build/ffmpeg"
./configure --prefix="$made" \
  --arch=x86_64 --target-os=mingw32 --enable-cross-compile --cross-prefix=$host- \
  --cc=$host-gcc-posix --cxx=$host-g++-posix --pkg-config=pkg-config --pkg-config-flags=--static \
  --extra-cflags="-ffile-prefix-map=$work=." --extra-ldflags="-L$made/lib $link" \
  --enable-gpl --enable-version3 \
  --disable-autodetect --enable-w32threads --enable-libx264 --enable-libzimg --enable-libdav1d \
  --enable-shared --disable-static --disable-debug --disable-doc --disable-ffplay \
  --disable-network --disable-protocols $(each enable-protocol file pipe concat) \
  --disable-devices --enable-indev=lavfi \
  $(each disable-demuxer "${never_opened[@]}") \
  --disable-encoders $(each enable-encoder "${makes[@]}") \
  --disable-muxers $(each enable-muxer "${writes[@]}") 2>&1 | tee "$work/configured.txt"
if grep "did not match anything" "$work/configured.txt"; then
  echo "FFmpeg doesn't know everything it was asked for" >&2
  exit 1
fi
# It tells whoever asks how it was built. Where on the disk that was is nobody's business.
sed -i "s#$work#.#g" config.h
make -j"$jobs"
make install-progs install-libs

# ---- What comes out -------------------------------------------------------------------------------

rm -f "$out"/*.exe "$out"/*.dll
cp "$made"/bin/{ffmpeg,ffprobe}.exe "$made"/bin/*.dll "$out/"
$host-strip --strip-all "$out"/*.exe "$out"/*.dll

# Nothing but Windows' own libraries and its own may be asked for.
needed=$($host-objdump -p "$out"/*.exe "$out"/*.dll | sed -n 's/.*DLL Name: //p' | sort -fu)
while read -r dll; do
  case ${dll,,} in
    av*-*.dll | sw*-*.dll) [[ -f $out/$dll ]] ;;
    kernel32.dll | msvcrt.dll | user32.dll | advapi32.dll | bcrypt.dll | ole32.dll | shell32.dll | \
      psapi.dll | gdi32.dll | oleaut32.dll | shlwapi.dll | ucrtbase.dll | api-ms-win-*) ;;
    *) echo "it would need $dll" >&2; exit 1 ;;
  esac
done <<< "$needed"

(cd "$out" && sha256sum -- *.exe *.dll) > "$work/fingerprints.txt"
if diff "$recipe/fingerprints.txt" "$work/fingerprints.txt"; then
  echo "The same as ever, byte for byte"
else
  # Not wrong in itself: a newer compiler does it too.
  echo "Not byte for byte what fingerprints.txt says"
fi
echo "FFmpeg ${version[ffmpeg]} is in $out"
