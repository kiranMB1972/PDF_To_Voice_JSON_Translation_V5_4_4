import java.net.ServerSocket; import java.net.Socket; import java.util.*;
/** V5.4.4 test stand-in: accepts the connection and then says NOTHING (a frozen service: port open, no answer) */
public class FakeHang { public static void main(String[] a) throws Exception { List<Socket> keep = new ArrayList<>(); try (ServerSocket s = new ServerSocket(Integer.getInteger("server.port"))) { while (true) keep.add(s.accept()); } } }
