//! A page draws pictures of 1920 x 1080 and puts each in memory it shares with this program, which takes
//! a copy as it would to hand it to FFmpeg. The window is never shown.
#![windows_subsystem = "windows"]

use std::time::{Duration, Instant};

use tao::event::{Event, StartCause};
use tao::event_loop::{ControlFlow, EventLoopBuilder};
use tao::window::WindowBuilder;
use webview2_com::Microsoft::Web::WebView2::Win32::{
    COREWEBVIEW2_SHARED_BUFFER_ACCESS_READ_WRITE, ICoreWebView2_17, ICoreWebView2Environment12,
};
use windows::core::{Interface, w};
use wry::{WebViewBuilder, WebViewExtWindows};

const BYTES: usize = 1920 * 1080 * 4;

const PAGE: &str = r"<!doctype html><script>
const canvas = new OffscreenCanvas(1920, 1080);
const ctx = canvas.getContext('2d', { alpha: false });
let next;
window.go = () => next();
chrome.webview.addEventListener('sharedbufferreceived', async (e) => {
  const shared = new Uint8Array(e.getBuffer());
  const draw = [], copy = [], hand = [];
  for (let i = 0; i < 120; i++) {
    const a = performance.now();
    for (let k = 0; k < 300; k++) {
      ctx.fillStyle = `hsl(${(i * 3 + k * 7) % 360} 60% 50%)`;
      ctx.fillRect((k * 97 + i * 5) % 1900, (k * 53) % 1060, 80, 60);
    }
    ctx.fillStyle = '#010203';
    ctx.fillRect(0, 0, 8, 8);
    const f = new VideoFrame(canvas, { timestamp: 0 });
    const b = performance.now();
    await f.copyTo(shared, { format: 'BGRX' });
    f.close();
    shared[4] = i;
    const c = performance.now();
    await new Promise((r) => { next = r; window.ipc.postMessage('picture'); });
    copy.push(c - b); hand.push(performance.now() - c);
  }
  const mid = (x) => x.sort((a, b) => a - b)[x.length >> 1].toFixed(2);
  window.ipc.postMessage(`done: into the shared memory ${mid(copy)} ms, handed over and back ${mid(hand)} ms`);
});
window.ipc.postMessage('ready');
</script>";

fn main() {
    let events = EventLoopBuilder::<String>::with_user_event().build();
    let window = WindowBuilder::new()
        .with_visible(false)
        .build(&events)
        .expect("a window");
    let to_us = events.create_proxy();
    let page = WebViewBuilder::new()
        .with_html(PAGE)
        .with_ipc_handler(move |said| {
            let _ = to_us.send_event(said.body().clone());
        })
        .build(&window)
        .expect("a page");
    let mut shared: Option<*mut u8> = None;
    let mut kept = vec![0u8; BYTES];
    let mut copying = Duration::ZERO;
    let (mut pictures, mut right) = (0u32, 0u32);
    let began = Instant::now();
    events.run(move |event, _, flow| {
        *flow = ControlFlow::WaitUntil(began + Duration::from_secs(40));
        match event {
            Event::UserEvent(said) if said == "ready" => {
                // SAFETY: plain calls into WebView2; the memory lives until the program ends.
                let at = unsafe {
                    let env: ICoreWebView2Environment12 =
                        page.environment().cast().expect("new enough");
                    let buffer = env.CreateSharedBuffer(BYTES as u64).expect("shared memory");
                    let mut at = std::ptr::null_mut();
                    buffer.Buffer(&mut at).expect("its address");
                    let web: ICoreWebView2_17 = page.webview().cast().expect("new enough");
                    web.PostSharedBufferToScript(
                        &buffer,
                        COREWEBVIEW2_SHARED_BUFFER_ACCESS_READ_WRITE,
                        w!("{}"),
                    )
                    .expect("handed to the page");
                    std::mem::forget(buffer);
                    at
                };
                shared = Some(at);
            }
            Event::UserEvent(said) if said == "picture" => {
                let start = Instant::now();
                // SAFETY: the page waits for our answer before it writes there again.
                unsafe {
                    std::ptr::copy_nonoverlapping(shared.expect("made"), kept.as_mut_ptr(), BYTES)
                };
                copying += start.elapsed();
                // The corner's color, and the picture's own number that the page wrote in.
                right += u32::from(kept[..3] == [3, 2, 1] && kept[4] == pictures as u8);
                pictures += 1;
                page.evaluate_script("go()").expect("an answer");
            }
            Event::UserEvent(said) => {
                let ms = copying.as_secs_f64() * 1000.0 / f64::from(pictures.max(1));
                let said =
                    format!("{said}, copied here {ms:.2} ms; {right} of {pictures} came whole\n");
                std::fs::write(std::env::args().nth(1).expect("where to write"), said)
                    .expect("written");
                *flow = ControlFlow::Exit;
            }
            Event::NewEvents(StartCause::ResumeTimeReached { .. }) => *flow = ControlFlow::Exit,
            _ => {}
        }
    });
}
