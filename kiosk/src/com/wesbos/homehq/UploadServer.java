package com.wesbos.homehq;

import android.net.Uri;
import android.util.Log;
import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.Collections;

/**
 * Lets phones on the same Wi-Fi send photos to the frame. The dashboard shows a QR code for
 * http://<frame-ip>:8080/?k=<key>; the page there resizes photos on the phone and posts them
 * here, one request per photo. Every request must carry the key, so only someone who can see the
 * frame's screen can upload. Photos land in /sdcard/Pictures/Dashboard, where the slideshow reads.
 */
final class UploadServer extends Thread {
  static final int PORT = 8080;
  static final long MAX_BYTES = 30L * 1024 * 1024;
  static final File DIR = new File("/sdcard/Pictures/Dashboard");
  private static final String TAG = "FamilyUpload";

  private final String key;
  private final byte[] page;
  private ServerSocket server;

  UploadServer(String key, byte[] page) {
    super("upload-server");
    setDaemon(true);
    this.key = key;
    this.page = page;
  }

  @Override
  public void run() {
    try {
      server = new ServerSocket(PORT);
    } catch (IOException e) {
      Log.w(TAG, "Can't listen on " + PORT, e);
      return;
    }
    while (!server.isClosed()) {
      try {
        final Socket s = server.accept();
        new Thread(new Runnable() {
          @Override
          public void run() { handle(s); }
        }).start();
      } catch (IOException e) {
        if (!server.isClosed()) Log.w(TAG, "accept failed", e);
      }
    }
  }

  void close() {
    try {
      if (server != null) server.close();
    } catch (IOException ignored) {
    }
  }

  /** The address phones should open, or "" when the frame has no Wi-Fi address. */
  String address() {
    String ip = wifiIp();
    return ip.isEmpty() ? "" : "http://" + ip + ":" + PORT + "/?k=" + key;
  }

  static String wifiIp() {
    try {
      for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
        if (!ni.isUp() || ni.isLoopback()) continue;
        for (InetAddress a : Collections.list(ni.getInetAddresses())) {
          if (a instanceof Inet4Address && a.isSiteLocalAddress()) return a.getHostAddress();
        }
      }
    } catch (IOException ignored) {
    }
    return "";
  }

  private void handle(Socket sock) {
    try {
      sock.setSoTimeout(60000);
      InputStream in = new BufferedInputStream(sock.getInputStream());
      String request = readLine(in);
      if (request == null) return;
      String[] parts = request.split(" ");
      if (parts.length < 2) return;
      long length = -1;
      String line;
      while ((line = readLine(in)) != null && !line.isEmpty()) {
        int colon = line.indexOf(':');
        if (colon > 0 && line.substring(0, colon).trim().equalsIgnoreCase("content-length")) {
          try { length = Long.parseLong(line.substring(colon + 1).trim()); } catch (NumberFormatException ignored) { }
        }
      }
      Uri u = Uri.parse("http://frame" + parts[1]);
      String path = u.getPath() == null ? "/" : u.getPath();
      if (!key.equals(u.getQueryParameter("k"))) {
        respond(sock, 403, "text/plain", "This link has expired. Scan the QR code on the frame again.".getBytes("UTF-8"));
      } else if ("GET".equals(parts[0]) && "/".equals(path)) {
        respond(sock, 200, "text/html", page);
      } else if ("POST".equals(parts[0]) && "/upload".equals(path)) {
        if (length <= 0 || length > MAX_BYTES) {
          respond(sock, 413, "text/plain", "Photo too large".getBytes("UTF-8"));
          return;
        }
        save(in, length);
        respond(sock, 200, "text/plain", "ok".getBytes("UTF-8"));
      } else {
        respond(sock, 404, "text/plain", "Not found".getBytes("UTF-8"));
      }
    } catch (IOException e) {
      Log.w(TAG, "upload failed", e);
    } finally {
      try { sock.close(); } catch (IOException ignored) { }
    }
  }

  // Name is ours, not the phone's: the page always sends JPEG, and this avoids path tricks.
  private static void save(InputStream in, long length) throws IOException {
    if (!DIR.isDirectory() && !DIR.mkdirs()) throw new IOException("can't create " + DIR);
    String name = "phone-" + System.currentTimeMillis() + "-" + (int) (Math.random() * 1000);
    File tmp = new File(DIR, "." + name + ".part");
    OutputStream out = new FileOutputStream(tmp);
    try {
      byte[] buf = new byte[64 * 1024];
      long left = length;
      while (left > 0) {
        int n = in.read(buf, 0, (int) Math.min(buf.length, left));
        if (n < 0) throw new IOException("upload cut off");
        out.write(buf, 0, n);
        left -= n;
      }
    } catch (IOException e) {
      out.close();
      tmp.delete();
      throw e;
    }
    out.close();
    if (!tmp.renameTo(new File(DIR, name + ".jpg"))) {
      tmp.delete();
      throw new IOException("rename failed");
    }
  }

  private static String readLine(InputStream in) throws IOException {
    ByteArrayOutputStream b = new ByteArrayOutputStream();
    int c;
    while ((c = in.read()) != -1 && c != '\n') {
      if (b.size() > 8192) throw new IOException("header too long");
      if (c != '\r') b.write(c);
    }
    if (c == -1 && b.size() == 0) return null;
    return b.toString("UTF-8");
  }

  private static void respond(Socket sock, int code, String type, byte[] body) throws IOException {
    String reason = code == 200 ? "OK" : code == 403 ? "Forbidden" : code == 413 ? "Too Large" : "Not Found";
    OutputStream out = sock.getOutputStream();
    out.write(("HTTP/1.1 " + code + " " + reason + "\r\nContent-Type: " + type + "; charset=utf-8\r\n"
        + "Content-Length: " + body.length + "\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n").getBytes("UTF-8"));
    out.write(body);
    out.flush();
  }
}
