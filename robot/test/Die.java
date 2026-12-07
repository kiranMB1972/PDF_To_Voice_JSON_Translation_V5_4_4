/** V5.4.4 test stand-in: a service that always dies 0.3 s after it starts (to prove the robot pauses and then tries AGAIN instead of giving up for ever) */
public class Die { public static void main(String[] a) throws Exception { Thread.sleep(300); System.exit(3); } }
