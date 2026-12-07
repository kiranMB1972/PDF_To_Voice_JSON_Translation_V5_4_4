import java.net.ServerSocket;
public class FakeSvc { public static void main(String[] a) throws Exception { try (ServerSocket s = new ServerSocket(Integer.getInteger("server.port"))) { while (true) { s.accept().close(); } } } }
