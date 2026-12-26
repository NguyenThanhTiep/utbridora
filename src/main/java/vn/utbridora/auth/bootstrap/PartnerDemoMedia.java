package vn.utbridora.auth.bootstrap;

import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.*;
import java.nio.file.Files;
import javax.imageio.ImageIO;
import org.springframework.web.multipart.MultipartFile;

/** Original geometric demo artwork; never downloads or imitates an organization's real logo. */
final class PartnerDemoMedia {
    private PartnerDemoMedia() {}
    static byte[] png(int index,boolean logo)throws IOException {
        int w=logo?256:1200,h=logo?256:400;
        var image=new BufferedImage(w,h,BufferedImage.TYPE_INT_RGB);var g=image.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING,RenderingHints.VALUE_ANTIALIAS_ON);
        var color=Color.getHSBColor((index*.089f)%1,.67f,.49f);
        g.setPaint(new GradientPaint(0,0,color,w,h,new Color(15,54,77)));g.fillRect(0,0,w,h);
        g.setColor(new Color(255,255,255,30));for(int n=0;n<7;n++)g.fillOval(w/2+n*65,-100+n*18,300,300);
        g.setColor(new Color(255,255,255,80));
        if(!logo)for(int n=0;n<8;n++){int x=650+n*70,y=180+(n%3)*25;g.fillRoundRect(x,y,55,h-y,5,5);}
        g.setColor(Color.WHITE);g.setFont(new Font("SansSerif",Font.BOLD,logo?72:44));
        g.drawString(logo?String.format("%02d",index+1):"KẾT NỐI ĐÀO TẠO VÀ THỰC TIỄN",logo?72:48,logo?130:145);
        g.setFont(new Font("SansSerif",Font.BOLD,logo?20:26));g.drawString("MÔ PHỎNG",logo?59:48,logo?190:205);
        if(!logo){g.setFont(new Font("SansSerif",Font.PLAIN,22));g.drawString("UT.Bridora · Hình minh họa tổng hợp cho môi trường demo",48,252);}
        g.dispose();var bytes=new ByteArrayOutputStream();ImageIO.write(image,"png",bytes);return bytes.toByteArray();
    }
    record Upload(String filename,String contentType,byte[] bytes) implements MultipartFile {
        public String getName(){return "file";}public String getOriginalFilename(){return filename;}
        public String getContentType(){return contentType;}public boolean isEmpty(){return bytes.length==0;}
        public long getSize(){return bytes.length;}public byte[] getBytes(){return bytes.clone();}
        public InputStream getInputStream(){return new ByteArrayInputStream(bytes);}
        public void transferTo(File file)throws IOException {Files.write(file.toPath(),bytes);}
        @Override public boolean equals(Object o){return o instanceof Upload u&&java.util.Objects.equals(filename,u.filename)&&java.util.Objects.equals(contentType,u.contentType)&&java.util.Arrays.equals(bytes,u.bytes);}
        @Override public int hashCode(){return 31*java.util.Objects.hash(filename,contentType)+java.util.Arrays.hashCode(bytes);}
        @Override public String toString(){return "Upload[filename="+filename+", contentType="+contentType+", bytes="+bytes.length+"B]";}
    }
}
